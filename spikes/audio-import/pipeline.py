"""Audio import spike: the GPU steps on Modal. Throwaway.

Songs live on the volume `audio-spike` at /songs/<slug>/song.mp3; each step writes
next to it. See README.md for the order of the steps. Each function returns its in-container seconds, for the cost per song.
"""
import json
import time

import modal

GPU = "L4"
CORES, MEM_GIB = 4, 16
RATE_PER_HOUR = 0.74 + CORES * 0.0473 + MEM_GIB * 0.008  # modal billing rates, 2026-12-08

app = modal.App("audio-spike")
vol = modal.Volume.from_name("audio-spike")
V = "/vol"



def song_slugs(only: str = "") -> list[str]:
    """The songs with a recording in a checkout of sheetlibrary-dataset, at $DATASET."""
    import os
    root = os.path.join(os.environ["DATASET"], "songs")
    return sorted(s for s in os.listdir(root)
                  if os.path.isfile(os.path.join(root, s, "song.mp3")) and (not only or s == only))


def cost(seconds: float) -> float:
    return seconds * RATE_PER_HOUR / 3600


# ---------------------------------------------------------------- 2.1 vocals

sep_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("audio-separator[gpu]==0.49.1")
)

SEP_MODEL = "model_bs_roformer_ep_317_sdr_12.9755.ckpt"


@app.function(gpu=GPU, cpu=CORES, memory=MEM_GIB * 1024, image=sep_image,
              volumes={V: vol}, timeout=1800)
def separate(slug: str) -> dict:
    import os, shutil, subprocess, tempfile
    from audio_separator.separator import Separator

    start = time.time()
    d = f"{V}/songs/{slug}"
    tmp = tempfile.mkdtemp()
    sep = Separator(output_dir=tmp, output_format="WAV", model_file_dir=f"{V}/models")
    sep.load_model(model_filename=SEP_MODEL)
    loaded = time.time()
    outs = sep.separate(f"{d}/song.mp3")
    for o in outs:
        p = o if os.path.isabs(o) else os.path.join(tmp, o)
        name = "vocals.wav" if "(Vocals)" in o else "instrumental.wav"
        shutil.move(p, f"{d}/{name}")
    # A small mp3 of the vocals, to listen to.
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{d}/vocals.wav",
                    "-ac", "1", "-b:a", "96k", f"{d}/vocals-review.mp3"], check=True)
    vol.commit()
    end = time.time()
    return {"slug": slug, "outputs": sorted(os.listdir(d)), "load_s": loaded - start,
            "separate_s": end - loaded, "total_s": end - start, "cost": cost(end - start)}


@app.local_entrypoint()
def separate_all(only: str = ""):
    slugs = song_slugs(only)
    results = list(separate.map(slugs))
    for r in results:
        print(json.dumps(r))
    print(f"total ${sum(r['cost'] for r in results):.3f}")


# ---------------------------------------------------------------- 2.2 alignment

align_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "espeak-ng")
    .pip_install("torch==2.7.1", "torchaudio==2.7.1", "transformers>=4.50,<5", "soundfile", "phonemizer==3.3.0")
)

XLSR_MODEL = "facebook/wav2vec2-xlsr-53-espeak-cv-ft"
DE_MODEL = "jonatasgrosman/wav2vec2-large-xlsr-53-german"
SR = 16000
FRAME_S = 320 / SR  # both models give one frame per 20 ms


def lyric_chars(lyrics: str):
    """The letters to align: (line index, char index, char) for every letter of every
    lyric line, grouped by word. Label and blank lines are skipped."""
    lines = [l for l in lyrics.split("\n") if l.strip() and not (l.startswith("[") and l.endswith("]"))]
    words = []
    for li, line in enumerate(lines):
        i = 0
        for w in line.split(" "):
            if w:
                words.append({"line": li, "start": i, "end": i + len(w), "text": w})
            i += len(w) + 1
    return lines, words


def chunked_emission(model_fn, wav, chunk_s=20, pad_s=2):
    """Run a wav2vec2-style model over long audio in windows with context on both sides,
    keeping the middle of each window. Returns log-probs, frames x labels."""
    import torch
    n = wav.shape[-1]
    chunk, pad = chunk_s * SR, pad_s * SR
    outs = []
    for s in range(0, n, chunk):
        a, b = max(0, s - pad), min(n, s + chunk + pad)
        with torch.inference_mode():
            em = model_fn(wav[:, a:b])  # 1 x frames x labels
        f0 = round((s - a) / 320)
        f1 = f0 + round((min(s + chunk, n) - s) / 320)
        outs.append(em[0, f0:f1])
    return torch.cat(outs).float().log_softmax(-1)  # idempotent if already log-probs


def align_tokens(emission, targets, blank):
    import torch
    import torchaudio.functional as F
    t = torch.tensor([targets], dtype=torch.int32, device=emission.device)
    tokens, scores = F.forced_align(emission.unsqueeze(0), t, blank=blank)
    return F.merge_tokens(tokens[0], scores[0].exp())


@app.function(gpu=GPU, cpu=CORES, memory=MEM_GIB * 1024, image=align_image,
              volumes={V: vol}, timeout=1800)
def align(slug: str, lyrics: str, vocals: str = "vocals.wav", tag: str = "", aligners: str = "mms,de") -> dict:
    import unicodedata
    import torch, torchaudio

    start = time.time()
    d = f"{V}/songs/{slug}"
    wav, sr = torchaudio.load(f"{d}/{vocals}")
    wav = torchaudio.functional.resample(wav.mean(0, keepdim=True), sr, SR).cuda()
    lines, words = lyric_chars(lyrics)
    import os
    out_path = f"{d}/align{tag}.json"
    result = json.load(open(out_path)) if os.path.isfile(out_path) else {}
    result.update({"slug": slug, "vocals": vocals, "lines": lines})
    which = aligners.split(",")

    def run(name, emission, to_tokens, blank, sep=None, word_tokens=None):
        # Tokens for each letter, remembering which word and letter they came from. With
        # word_tokens (phonemes), each token names the letter it stands for.
        targets, owner = [], []
        for wi, w in enumerate(words):
            if sep is not None and targets:
                targets.append(sep); owner.append(None)
            pairs = word_tokens(wi) if word_tokens else \
                [(tok, ci) for ci, ch in enumerate(w["text"]) for tok in to_tokens(ch)]
            for tok, ci in pairs:
                targets.append(tok); owner.append((wi, ci))
        spans = align_tokens(emission, targets, blank)
        out = [{**w, "t0": None, "t1": None, "score": None, "chars": {}} for w in words]
        for span, o in zip(spans, owner):
            if o is None:
                continue
            wi, ci = o
            ww = out[wi]
            t0, t1 = span.start * FRAME_S, span.end * FRAME_S
            c = ww["chars"].setdefault(ci, [t0, t1])
            c[0], c[1] = min(c[0], t0), max(c[1], t1)
            ww["t0"] = t0 if ww["t0"] is None else min(ww["t0"], t0)
            ww["t1"] = t1 if ww["t1"] is None else max(ww["t1"], t1)
            ww.setdefault("_scores", []).append(span.score)
        for ww in out:
            s = ww.pop("_scores", [])
            ww["score"] = sum(s) / len(s) if s else None
        result[name] = out

    if "mms" in which:
        # MMS: romanized letters a-z.
        t = time.time()
        bundle = torchaudio.pipelines.MMS_FA
        mms = bundle.get_model(with_star=False).cuda()
        mdict = bundle.get_dict(star=None)

        def mms_tokens(ch):
            ch = "ss" if ch == "ß" else ch
            s = unicodedata.normalize("NFKD", ch.lower())
            return [mdict[c] for c in s if c in mdict]

        em = chunked_emission(lambda x: mms(x)[0], wav)
        run("mms", em, mms_tokens, blank=0)
        result["mms_s"] = time.time() - t

    if "de" in which:
        # German wav2vec2: its own letters, including ä ö ü ß, with | between words.
        t = time.time()
        from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
        proc = Wav2Vec2Processor.from_pretrained(DE_MODEL, cache_dir=f"{V}/models")
        de = Wav2Vec2ForCTC.from_pretrained(DE_MODEL, cache_dir=f"{V}/models").cuda().eval()
        vocab = proc.tokenizer.get_vocab()

        def de_tokens(ch):
            ch = ch.lower()
            if ch in vocab:
                return [vocab[ch]]
            s = unicodedata.normalize("NFKD", ch)
            return [vocab[c] for c in s if c in vocab]

        em = chunked_emission(lambda x: de(x).logits, wav)
        run("de", em, de_tokens, blank=proc.tokenizer.pad_token_id, sep=vocab.get("|"))
        result["de_s"] = time.time() - t

    if "xlsr" in which:
        # XLS-R phonemes: espeak-ng's German voice reads each word, the model aligns the phonemes.
        # A word's letters share out its phonemes in order (design.md).
        t = time.time()
        import re
        from phonemizer import phonemize
        from phonemizer.separator import Separator
        from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor, AutoTokenizer
        tok = AutoTokenizer.from_pretrained(XLSR_MODEL, cache_dir=f"{V}/models")
        fe = Wav2Vec2FeatureExtractor.from_pretrained(XLSR_MODEL, cache_dir=f"{V}/models")
        xl = Wav2Vec2ForCTC.from_pretrained(XLSR_MODEL, cache_dir=f"{V}/models").cuda().eval()
        vocab = tok.get_vocab()
        clean = [re.sub(r"[^\w'’-]", "", w["text"]) or w["text"] for w in words]
        phones = phonemize(clean, language="de", backend="espeak", strip=True, njobs=1,
                           separator=Separator(phone=" ", word=" ", syllable=""))
        missing = {}

        def to_ids(ph):
            if ph in vocab:
                return [vocab[ph]]
            ids = [vocab[c] for c in ph if c in vocab]  # a phoneme the model lacks: its letters
            if not ids:
                missing[ph] = missing.get(ph, 0) + 1
            return ids

        per_word = []
        for w, ps in zip(words, phones):
            ids = [i for ph in ps.split() for i in to_ids(ph)]
            n, k = len(w["text"]), max(len(ids), 1)
            # phoneme j stands for the letters from j*n/k on
            per_word.append([(i, min(n - 1, j * n // k)) for j, i in enumerate(ids)])

        def xl_em(x):
            v = fe(x[0].cpu().numpy(), sampling_rate=SR, return_tensors="pt").input_values.cuda()
            return xl(v).logits

        em = chunked_emission(xl_em, wav)
        run("xlsr", em, None, blank=tok.pad_token_id, word_tokens=lambda wi: per_word[wi])
        # Letters with no phoneme of their own take the time of the phoneme before them.
        for ww in result["xlsr"]:
            last = None
            for ci in range(len(ww["text"])):
                if ci in ww["chars"]:
                    last = ww["chars"][ci]
                elif last is not None:
                    ww["chars"][ci] = list(last)
        result["xlsr_missing"] = missing
        result["xlsr_s"] = time.time() - t

    with open(f"{d}/align{tag}.json", "w") as f:
        json.dump(result, f, ensure_ascii=False)
    vol.commit()
    result["total_s"] = time.time() - start
    result["cost"] = cost(result["total_s"])
    return result


@app.local_entrypoint()
def align_all(lyrics_dir: str, only: str = ""):
    import os
    slugs = song_slugs(only)
    texts = [open(os.path.join(lyrics_dir, s + ".txt"), encoding="utf-8").read() for s in slugs]
    for r in align.starmap(zip(slugs, texts)):
        for name in ("mms", "de"):
            ws = r[name]
            missing = sum(1 for w in ws if w["t0"] is None)
            mean = sum(w["score"] or 0 for w in ws) / len(ws)
            print(f"{r['slug']:38} {name:3} words {len(ws):3} missing {missing} mean score {mean:.2f}")
        print(f"{'':38} mms {r['mms_s']:.1f}s de {r['de_s']:.1f}s total {r['total_s']:.1f}s ${r['cost']:.3f}")


# ---------------------------------------------------------------- review audio

@app.function(image=sep_image, volumes={V: vol}, timeout=600)
def review_audio(slug: str) -> str:
    import subprocess
    d = f"{V}/songs/{slug}"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{d}/song.mp3",
                    "-ac", "1", "-b:a", "64k", f"{d}/song-review.mp3"], check=True)
    vol.commit()
    return slug


@app.local_entrypoint()
def review_audio_all():
    print(list(review_audio.map(song_slugs())))


# ---------------------------------------------------------------- 3.1 beats and chords

BTC_COMMIT = "2682317be668032e6e4b269ded36adaa2ad57df0"  # master, unchanged since 2020
chord_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "git")
    .pip_install("torch==2.7.1", "torchaudio==2.7.1", "librosa==0.11.0", "mir_eval", "pyyaml",
                 "soundfile", "beat-this==1.1.0")
    .run_commands(
        f"git clone https://github.com/jayg996/BTC-ISMIR19 /btc && git -C /btc checkout {BTC_COMMIT}",
        # Two fixes for current libraries: yaml.load needs a Loader, torch.load defaults to weights only.
        "sed -i 's/yaml.load(f)/yaml.load(f, Loader=yaml.FullLoader)/' /btc/utils/hparams.py",
        "grep -rl 'np\\.float\\b\\|np\\.int\\b' /btc --include=*.py | xargs -r sed -i 's/np\\.float\\b/float/g; s/np\\.int\\b/int/g'",
    )
)


def btc_chords(path: str, large_voca: bool = True):
    """BTC on one audio file: a list of (start, end, label) in mir_eval chord syntax."""
    import sys, numpy as np, torch
    sys.path.insert(0, "/btc")
    from btc_model import BTC_model
    from utils.hparams import HParams
    from utils.mir_eval_modules import audio_file_to_features, idx2voca_chord, idx2chord

    config = HParams.load("/btc/run_config.yaml")
    if large_voca:
        config.feature["large_voca"] = True
        config.model["num_chords"] = 170
        ckpt, labels = "/btc/test/btc_model_large_voca.pt", idx2voca_chord()
    else:
        ckpt, labels = "/btc/test/btc_model.pt", idx2chord
    model = BTC_model(config=config.model).cuda().eval()
    cp = torch.load(ckpt, weights_only=False, map_location="cuda")
    model.load_state_dict(cp["model"])
    feature, frame_s, _ = audio_file_to_features(path, config)
    feature = (feature.T - cp["mean"]) / cp["std"]
    n = config.model["timestep"]
    pad = n - feature.shape[0] % n
    x = torch.tensor(np.pad(feature, ((0, pad), (0, 0))), dtype=torch.float32).unsqueeze(0).cuda()
    preds = []
    with torch.no_grad():
        for t in range(x.shape[1] // n):
            h, _ = model.self_attn_layers(x[:, n * t:n * (t + 1)])
            p, _ = model.output_layer(h)
            preds += p.squeeze().tolist()
    preds = preds[:feature.shape[0]]
    out, s = [], 0
    for i in range(1, len(preds) + 1):
        if i == len(preds) or preds[i] != preds[s]:
            out.append((round(s * frame_s, 3), round(i * frame_s, 3), labels[preds[s]]))
            s = i
    return out


@app.function(gpu=GPU, cpu=CORES, memory=MEM_GIB * 1024, image=chord_image,
              volumes={V: vol}, timeout=1800)
def beats_chords(slug: str) -> dict:
    from beat_this.inference import File2Beats

    start = time.time()
    d = f"{V}/songs/{slug}"
    f2b = File2Beats(checkpoint_path="final0", device="cuda", dbn=False)
    beats, downbeats = f2b(f"{d}/song.mp3")
    t_beats = time.time() - start
    t = time.time()
    import os
    chords = {"mix": btc_chords(f"{d}/song.mp3")}
    if os.path.isfile(f"{d}/instrumental.wav"):
        chords["instrumental"] = btc_chords(f"{d}/instrumental.wav")
    t_chords = time.time() - t
    result = {"slug": slug, "beats": [round(float(b), 3) for b in beats],
              "downbeats": [round(float(b), 3) for b in downbeats], "chords": chords}
    with open(f"{d}/chords.json", "w") as f:
        json.dump(result, f)
    vol.commit()
    total = time.time() - start
    return {"slug": slug, "beats": len(beats), "downbeats": len(downbeats),
            "chords_mix": len(chords["mix"]),
            "beats_s": t_beats, "chords_s": t_chords, "total_s": total, "cost": cost(total)}


@app.local_entrypoint()
def beats_chords_all(only: str = ""):
    slugs = song_slugs(only)
    rs = list(beats_chords.map(slugs))
    for r in rs:
        print(json.dumps(r))
    print(f"total ${sum(r['cost'] for r in rs):.3f}")


# ---------------------------------------------------------------- 4.1 ChordMini probabilities

CM_COMMIT = "aa6e3a8d7b017f082fd2aaff9329d5c26af49c03"  # main, unchanged since 2026-06

cm_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "git")
    .pip_install("torch==2.7.1", "librosa==0.10.1", "numpy==1.26.4", "scipy==1.13.1", "soundfile",
                 "pyyaml", "mir_eval", "tqdm", "matplotlib==3.10.1", "seaborn==0.13.2", "scikit-learn==1.6.1")
    .run_commands(f"git clone https://github.com/ptnghia-j/ChordMini /cm && git -C /cm checkout {CM_COMMIT}")
)


@app.function(gpu=GPU, cpu=CORES, memory=MEM_GIB * 1024, image=cm_image,
              volumes={V: vol}, timeout=1800)
def chord_probs(slug: str, src: str = "song.mp3", tag: str = "") -> dict:
    import os, sys
    import numpy as np, torch
    os.chdir("/cm"); sys.path.insert(0, "/cm")
    from src.models import load_model
    from src.utils import HParams, idx2voca_chord
    from src.evaluation.utils.common import extract_song_features

    start = time.time()
    config = HParams.load("/cm/config/ChordMini.yaml")
    model, mean, std = load_model("/cm/checkpoints/btc_model_best.pth", "BTC", config, "cuda")
    model.eval()
    feats, frame_s = extract_song_features(f"{V}/songs/{slug}/{src}", config)
    n, L = feats.shape[0], 108
    x = (feats - np.asarray(mean)) / (np.asarray(std) + 1e-8)
    pad = (-n) % L + L
    x = np.pad(x, ((0, pad), (0, 0)))
    acc = np.zeros((n, 170)); cnt = np.zeros(n)
    with torch.no_grad():
        for s in range(0, n, L // 2):  # half-overlapping windows, probabilities averaged
            w = torch.tensor(x[s:s + L], dtype=torch.float32, device="cuda").unsqueeze(0)
            p = torch.softmax(model(w), dim=-1)[0].cpu().numpy()
            k = min(L, n - s)
            acc[s:s + k] += p[:k]; cnt[s:s + k] += 1
    probs = (acc / cnt[:, None]).astype(np.float32)
    labels = idx2voca_chord()
    np.save(f"{V}/songs/{slug}/chordmini-probs{tag}.npy", probs)
    with open(f"{V}/songs/{slug}/chordmini-meta.json", "w") as f:
        json.dump({"frame_s": frame_s, "labels": [labels[i] for i in range(170)]}, f)
    vol.commit()
    total = time.time() - start
    return {"slug": slug, "src": src, "frames": n, "frame_s": frame_s, "row_sum_min": float(probs.sum(1).min()),
            "row_sum_max": float(probs.sum(1).max()), "total_s": total, "cost": cost(total)}


@app.local_entrypoint()
def chord_probs_all(only: str = ""):
    slugs = song_slugs(only)
    rs = list(chord_probs.map(slugs))
    for r in rs:
        print(json.dumps(r))
    print(f"total ${sum(r['cost'] for r in rs):.3f}")


# ---------------------------------------------------------------- 5.2 stems, bass note, more listeners

@app.function(gpu=GPU, cpu=CORES, memory=MEM_GIB * 1024, image=sep_image.pip_install("librosa==0.10.1"),
              volumes={V: vol}, timeout=1800)
def stems(slug: str) -> dict:
    """Four stems with Demucs; writes bass.wav, nodrums.wav (bass + other, no vocals or drums),
    nonvocal.wav (bass + drums + other), vocals-demucs.wav
    and bass-chroma.npy (12 pitch classes of the bass, on ChordMini's frames)."""
    import os, shutil, tempfile
    import numpy as np, soundfile as sf, librosa
    from audio_separator.separator import Separator

    start = time.time()
    d = f"{V}/songs/{slug}"
    tmp = tempfile.mkdtemp()
    sep = Separator(output_dir=tmp, output_format="WAV", model_file_dir=f"{V}/models")
    sep.load_model(model_filename="htdemucs_ft.yaml")
    got = {}
    for o in sep.separate(f"{d}/song.mp3"):
        p = o if os.path.isabs(o) else os.path.join(tmp, o)
        for k in ("Bass", "Other", "Drums", "Vocals"):
            if f"({k})" in o:
                got[k] = p
    bass, sr = sf.read(got["Bass"]); other, _ = sf.read(got["Other"]); drums, _ = sf.read(got["Drums"])
    n = min(len(bass), len(other), len(drums))
    sf.write(f"{d}/nodrums.wav", bass[:n] + other[:n], sr)
    sf.write(f"{d}/nonvocal.wav", bass[:n] + other[:n] + drums[:n], sr)
    shutil.move(got["Vocals"], f"{d}/vocals-demucs.wav")
    shutil.move(got["Bass"], f"{d}/bass.wav")
    y, _ = librosa.load(f"{d}/bass.wav", sr=22050, mono=True)
    # Same frames as ChordMini (hop 2048 at 22050 Hz); bass range C1 to B3.
    C = np.abs(librosa.cqt(y, sr=22050, hop_length=2048, fmin=librosa.note_to_hz("C1"), n_bins=36, bins_per_octave=12))
    chroma = C.reshape(3, 12, -1).sum(0).T
    energy = chroma.sum(1, keepdims=True)
    np.save(f"{d}/bass-chroma.npy", np.hstack([chroma / (energy + 1e-9), energy]).astype(np.float32))
    vol.commit()
    total = time.time() - start
    return {"slug": slug, "frames": chroma.shape[0], "total_s": total, "cost": cost(total)}


@app.local_entrypoint()
def round3_all(only: str = ""):
    slugs = song_slugs(only)
    rs = list(stems.map(slugs))
    for r in rs:
        print(json.dumps(r))
    jobs = [(s, "instrumental.wav", "-inst") for s in slugs] + [(s, "nodrums.wav", "-nodrums") for s in slugs]
    rs2 = list(chord_probs.starmap(jobs))
    for r in rs2:
        print(json.dumps(r))
    print(f"stems ${sum(r['cost'] for r in rs):.3f}  chords ${sum(r['cost'] for r in rs2):.3f}")


# ---------------------------------------------------------------- 5.2b tuning
# Some recordings sit between two semitones; ChordMini then hears the key above in one track
# and the key below in another. Estimate the tuning of the mix and shift every track back.

@app.function(cpu=CORES, memory=MEM_GIB * 1024, image=sep_image.pip_install("librosa==0.10.1"),
              volumes={V: vol}, timeout=1800)
def retune(slug: str) -> dict:
    """Shift every track there is back to standard pitch. Also, for no separation: the harmonic part
    of the tuned mix (harm-t.wav, most of the drums gone), the mix as a wav for the aligners
    (song.wav), and the low notes of the mix's harmonic part in place of the bass track
    (bass-chroma-mix.npy, the same range and frames as bass-chroma.npy)."""
    import os
    import numpy as np, soundfile as sf, librosa
    start = time.time()
    d = f"{V}/songs/{slug}"
    y, sr = librosa.load(f"{d}/song.mp3", sr=22050, mono=True)
    harm = librosa.effects.harmonic(y)
    tuning = float(librosa.estimate_tuning(y=harm, sr=sr, bins_per_octave=36))  # in semitones
    sf.write(f"{d}/song.wav", y, sr)
    for src, out in (("song.mp3", "song-t.wav"), ("instrumental.wav", "instrumental-t.wav"),
                     ("nodrums.wav", "nodrums-t.wav"), ("nonvocal.wav", "nonvocal-t.wav")):
        if src != "song.mp3" and not os.path.isfile(f"{d}/{src}"):
            continue
        z = y if src == "song.mp3" else librosa.load(f"{d}/{src}", sr=22050, mono=True)[0]
        z = librosa.effects.pitch_shift(z, sr=sr, n_steps=-tuning)
        sf.write(f"{d}/{out}", z, sr)
        if src == "song.mp3":
            sf.write(f"{d}/harm-t.wav", librosa.effects.harmonic(z), sr)
    C = np.abs(librosa.cqt(harm, sr=sr, hop_length=2048, fmin=librosa.note_to_hz("C1"), n_bins=36, bins_per_octave=12))
    chroma = C.reshape(3, 12, -1).sum(0).T
    energy = chroma.sum(1, keepdims=True)
    np.save(f"{d}/bass-chroma-mix.npy", np.hstack([chroma / (energy + 1e-9), energy]).astype(np.float32))
    vol.commit()
    total = time.time() - start
    return {"slug": slug, "tuning_semitones": round(tuning, 3), "total_s": total, "cost": total * (CORES * 0.0473 + MEM_GIB * 0.008) / 3600}


@app.local_entrypoint()
def retune_all(only: str = ""):
    slugs = song_slugs(only)
    rs = list(retune.map(slugs))
    for r in rs:
        print(json.dumps(r))
    jobs = [(s, f, t) for s in slugs for f, t in (("song-t.wav", "-t"), ("instrumental-t.wav", "-inst-t"), ("nodrums-t.wav", "-nodrums-t"))]
    rs2 = list(chord_probs.starmap(jobs))
    print(f"retune ${sum(r['cost'] for r in rs):.3f}  chords ${sum(r['cost'] for r in rs2):.3f}  "
          f"chords s {min(r['total_s'] for r in rs2):.0f}-{max(r['total_s'] for r in rs2):.0f}")


# ---------------------------------------------------------------- audio-import-models: everything, fresh

TUNED = {"song-t.wav": "-t", "instrumental-t.wav": "-inst-t", "nodrums-t.wav": "-nodrums-t",
         "nonvocal-t.wav": "-nonvocal-t", "harm-t.wav": "-harm-t"}
VOCALS = {"vocals.wav": "", "vocals-demucs.wav": "-demucs", "song.wav": "-mix"}


@app.local_entrypoint()
def models_all(lyrics_dir: str, only: str = "", rof: bool = True):
    """Every GPU step for the three ways of separating: BS-RoFormer and Demucs (round 3),
    Demucs alone, and none. With --no-rof, BS-RoFormer is left out."""
    import os
    slugs = song_slugs(only)
    texts = {s: open(os.path.join(lyrics_dir, s + ".txt"), encoding="utf-8").read() for s in slugs}
    spent = 0.0
    def note(step, rs):
        nonlocal spent
        c = sum(r["cost"] for r in rs if r.get("cost"))
        spent += c
        print(f"{step:10} ${c:.3f}  in-container s " + " ".join(f"{r['total_s']:.0f}" for r in rs), flush=True)
    if rof:
        note("separate", list(separate.map(slugs)))
    note("stems", list(stems.map(slugs)))
    note("beats", list(beats_chords.map(slugs)))
    note("retune", list(retune.map(slugs)))
    vocals = [v for v in VOCALS if rof or v != "vocals.wav"]
    jobs = [(s, texts[s], v, VOCALS[v]) for s in slugs for v in vocals]
    note("align", list(align.starmap(jobs)))
    tracks = [("song.mp3", "")] + [(f, t) for f, t in TUNED.items() if rof or f != "instrumental-t.wav"]
    note("chords", list(chord_probs.starmap([(s, f, t) for s in slugs for f, t in tracks])))
    print(f"total ${spent:.2f}")


@app.local_entrypoint()
def align_more(lyrics_dir: str, aligners: str, vocals: str = "vocals-demucs.wav", only: str = ""):
    """More aligners on one input, added to its align file (tag as in VOCALS)."""
    import os
    slugs = song_slugs(only)
    tag = VOCALS[vocals]
    jobs = [(s, open(os.path.join(lyrics_dir, s + ".txt"), encoding="utf-8").read(), vocals, tag, aligners)
            for s in slugs]
    rs = list(align.starmap(jobs))
    for r in rs:
        extra = {k: v for k, v in r.items() if k.endswith("_missing") or k.endswith("_s")}
        print(r["slug"], json.dumps(extra, ensure_ascii=False))
    print(f"total ${sum(r['cost'] for r in rs):.3f}")
