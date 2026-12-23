"""Beat and chord evidence. Run under /music/bin/python."""

import json
import sys
from pathlib import Path

import numpy as np

TRACKS = {"mix": "song.mp3", "instrumental": "instrumental.wav", "band": "band.wav"}


def beats(directory):
    from beat_this.inference import File2Beats

    detect = File2Beats(checkpoint_path="/final0.ckpt", device="cuda", dbn=False)
    times, downbeats = detect(str(directory / "song.mp3"))
    (directory / "beats.json").write_text(
        json.dumps(
            {
                "beats": [round(float(t), 3) for t in times],
                "downbeats": [round(float(t), 3) for t in downbeats],
            }
        )
    )


def tuning_offset(audio, rate):
    """Semitones from the nearest note, with ties measured from the higher one."""
    import librosa

    # Librosa reports the lower edge of each one-cent bin. Move the frequency
    # scale up half a cent so the bin for an exact tie straddles the midpoint.
    cent = 0.01  # semitones
    analysis_rate = rate * 2 ** (cent / 2 / 12)
    # A longer window with zero padding resolves low notes near the midpoint.
    offset = librosa.estimate_tuning(
        y=librosa.effects.harmonic(audio),
        sr=analysis_rate,
        resolution=cent,
        bins_per_octave=12,
        win_length=8192,
        hop_length=2048,
        n_fft=16384,
    )
    return -0.5 if offset == 0.5 else offset


def spectrum(audio, rate, hop, tuning, *, n_bins, bins_per_octave):
    """Analyze the original audio on a frequency grid tuned to the mix."""
    import librosa

    return np.abs(
        librosa.cqt(
            audio,
            sr=rate,
            hop_length=hop,
            fmin=librosa.note_to_hz("C1"),
            n_bins=n_bins,
            bins_per_octave=bins_per_octave,
            # Librosa expects fractions of a bin. Our offset is in semitones.
            tuning=tuning * (bins_per_octave / 12),
        )
    )


def bass_features(audio, rate, hop, tuning):
    notes = spectrum(audio, rate, hop, tuning, n_bins=36, bins_per_octave=12)
    chroma = notes.reshape(3, 12, -1).sum(0).T
    energy = chroma.sum(1, keepdims=True)
    return np.hstack([chroma / (energy + 1e-9), energy]).astype(np.float32)


def probabilities(model, features, mean, std):
    import torch

    # The checkpoint was trained on 108 frames. Overlap by half a window.
    n, window = len(features), 108
    x = (features - np.asarray(mean)) / (np.asarray(std) + 1e-8)
    x = np.pad(x, ((0, window), (0, 0)))
    scores = np.zeros((n, 170))
    count = np.zeros(n)
    with torch.no_grad():
        for start in range(0, n, window // 2):
            batch = torch.tensor(
                x[start : start + window], dtype=torch.float32, device="cuda"
            )
            result = torch.softmax(model(batch[None]), dim=-1)[0].cpu().numpy()
            size = min(window, n - start)
            scores[start : start + size] += result[:size]
            count[start : start + size] += 1
    return (scores / count[:, None]).astype(np.float32)


def chords(directory):
    import librosa

    sys.path.insert(0, "/cm")
    from src.models import load_model
    from src.utils import HParams, idx2voca_chord

    config = HParams.load("/cm/config/ChordMini.yaml")
    rate = config.mp3["song_hz"]
    hop = config.feature["hop_length"]
    mix, _ = librosa.load(directory / TRACKS["mix"], sr=rate)
    tuning = tuning_offset(mix, rate)
    bass, _ = librosa.load(directory / "bass.wav", sr=rate)
    bass = bass_features(bass, rate, hop, tuning)
    model, mean, std = load_model(
        "/cm/checkpoints/btc_model_best.pth", "BTC", config, "cuda"
    )
    model.eval()
    tracks = {}
    for name, source in TRACKS.items():
        if name == "mix":
            audio = mix
        else:
            audio, _ = librosa.load(directory / source, sr=rate)
        # Match ChordMini's extract_song_features with a shared tuning offset.
        magnitudes = spectrum(
            audio,
            rate,
            hop,
            tuning,
            n_bins=config.feature["n_bins"],
            bins_per_octave=config.feature["bins_per_octave"],
        )
        features = np.log(magnitudes + 1e-6).T.astype(np.float32)
        tracks[name] = probabilities(model, features, mean, std)
    labels = idx2voca_chord()
    np.savez(
        directory / "evidence.npz",
        bass=bass,
        frame=hop / rate,
        labels=[labels[i] for i in range(170)],
        **tracks,
    )


if __name__ == "__main__":
    {"beats": beats, "chords": chords}[sys.argv[1]](Path(sys.argv[2]))
