"""Pick one chord per beat (round 3). Copied from decode.py (4.2), plus: average several listeners,
favour chords on the bass note, and average the repeats of each part. Throwaway.

usage: decode.py <work dir> grid | write <sources> <bass_w> <repeat_a>

Round 2 notes:

(round 2 wrote results/<slug>/chords2.json)
- Vocabulary: major, minor and dominant 7th on 12 roots, and no chord (37 classes).
  Other qualities fold into the nearest: maj6/maj7/sus/aug -> major, min6/min7/dim/... -> minor.
- Probabilities are averaged over each beat.
- Key: the major or minor key whose chords hold the most probability (tonic counts extra).
- Chords outside the key are less likely, not forbidden (PRIOR).
- Viterbi over beats: a change costs CHANGE (CHANGE_DOWN on a bar's first beat); a chord
  that lasts a single beat costs SHORT on top.
"""
import json, os, sys
import numpy as np

S = os.environ.get("S") or sys.argv[1]
ALIGNER = os.environ.get("ALIGNER", "mms")  # whose word times line up the repeats
CHANGE, CHANGE_DOWN, SHORT = 2.0, 1.0, 2.0
PRIOR = {"key": 1.0, "secondary": 0.7, "other": 0.35}
ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
PC = {r: i for i, r in enumerate(ROOTS)} | {"Db": 1, "Eb": 3, "Gb": 6, "Ab": 8, "Bb": 10}
MAJ = {"maj", "maj6", "maj7", "sus2", "sus4", "aug", ""}
MIN = {"min", "min6", "min7", "minmaj7", "dim", "hdim7", "dim7"}
Q = ["", "m", "7"]
N = 36
NAMES = [ROOTS[i // 3] + Q[i % 3] for i in range(36)] + ["N"]


def reduce_index(label):
    if label in ("N", "X"):
        return N
    root, _, q = label.partition(":")
    return PC[root] * 3 + (0 if q in MAJ else 1 if q in MIN else 2)


def key_chords(tonic, minor):
    """class -> 'key' | 'secondary' for one key."""
    t = tonic
    if minor:
        key = [(t, 1), ((t + 5) % 12, 1), ((t + 7) % 12, 1), ((t + 7) % 12, 0), ((t + 7) % 12, 2),
               ((t + 3) % 12, 0), ((t + 8) % 12, 0), ((t + 10) % 12, 0)]
        sec = [((t + 3 + 7) % 12, 2), ((t + 8 + 7) % 12, 2), ((t + 10 + 7) % 12, 2), (t, 2)]
    else:
        key = [(t, 0), ((t + 2) % 12, 1), ((t + 4) % 12, 1), ((t + 5) % 12, 0), ((t + 7) % 12, 0),
               ((t + 7) % 12, 2), ((t + 9) % 12, 1)]
        sec = [((t + 2) % 12, 2), ((t + 4) % 12, 2), ((t + 9) % 12, 2), (t, 2), ((t + 11) % 12, 2)]
    out = {r * 3 + q: "key" for r, q in key}
    for r, q in sec:
        out.setdefault(r * 3 + q, "secondary")
    return out



import re
SRC = {"mix": "chordmini-probs.npy", "inst": "chordmini-probs-inst.npy", "nodrums": "chordmini-probs-nodrums.npy",
       "mix-t": "chordmini-probs-t.npy", "inst-t": "chordmini-probs-inst-t.npy", "nodrums-t": "chordmini-probs-nodrums-t.npy"}


def rotate(R, r):
    """Move every chord up r semitones (no chord stays)."""
    out = R.copy()
    out[:, :36] = np.roll(R[:, :36], 3 * r, axis=1)
    return out
_M = None
MEDIAN = bool(os.environ.get("MEDIAN"))


def load_R(slug, src):
    global _M
    d = f"{S}/results/{slug}"
    meta = json.load(open(f"{d}/chordmini-meta.json"))
    if _M is None:
        _M = np.zeros((170, 37))
        for i, lab in enumerate(meta["labels"]):
            _M[i, reduce_index(lab)] = 1
    R = np.load(f"{d}/{SRC[src]}") @ _M
    if src.endswith("-t"):
        # A recording half a semitone off was moved to the nearer semitone; the untuned mix may have
        # been heard a semitone higher or lower. Keep the key the untuned mix was heard in, so the
        # result can be compared with the sheet moved to that key.
        ref = (np.load(f"{d}/{SRC['mix']}") @ _M)[:, :36].sum(0)
        r = max((-1, 0, 1), key=lambda r: float(rotate(R, r)[:, :36].sum(0) @ ref))
        R = rotate(R, r)
    return R, meta["frame_s"]


def line_groups(slug):
    """flat lyric line index -> (part kind, line within the part), from the pasted lyrics."""
    out, label, k = [], None, 0
    for raw in open(f"{S}/lyrics/{slug}.txt", encoding="utf-8").read().split("\n"):
        m = re.match(r"^\[(.*)\]$", raw.strip())
        if m:
            label, k = re.sub(r"[\s\d.]+$", "", m.group(1)).lower(), 0
        elif raw.strip():
            out.append((label, k)); k += 1
    return out


def repeat_average(slug, R, fs, a, P=8):
    """Average each line with the same line in the other repeats of its part. Repeats are lined up
    word by word (P samples per word), so only repeats with the same number of words take part."""
    if a <= 0:
        return R
    al = json.load(open(f"{S}/results/{slug}/align.json"))
    words = {}
    for w in al[ALIGNER]:
        words.setdefault(w["line"], []).append(w)
    groups = line_groups(slug)
    assert len(groups) == len(al["lines"]), (slug, len(groups), len(al["lines"]))
    anchors = {}
    for li in range(len(al["lines"])):
        ws = words.get(li)
        if not ws:
            continue
        last = ws[-1]["t1"]
        nxt = words.get(li + 1)
        e = nxt[0]["t0"] if nxt and nxt[0]["t0"] < last + 3 else last + 1.0
        anchors[li] = [w["t0"] for w in ws] + [max(e, ws[-1]["t0"] + 0.2)]
    by = {}
    for li, g in enumerate(groups):
        if li in anchors and g[0] is not None:
            by.setdefault(g, []).append(li)
    out = R.copy()
    for g, lis in by.items():
        counts = [len(anchors[l]) for l in lis]
        m = max(set(counts), key=counts.count)
        lis = [l for l in lis if len(anchors[l]) == m]
        if len(lis) < 2:
            continue
        durs = [anchors[l][-1] - anchors[l][0] for l in lis]
        med = float(np.median(durs))
        # leave out lines whose alignment went wrong: much longer (a missing repeat) or shorter than the others
        lis = [l for l, d in zip(lis, durs) if 0.75 * med <= d <= 1.33 * med]
        if len(lis) < 2:
            continue
        # leave out repeats with no chords to hear (sung without accompaniment)
        lis = [l for l in lis if R[int(anchors[l][0] / fs):int(anchors[l][-1] / fs) + 1, 36].mean() < 0.5]
        if len(lis) < 2:
            continue
        u = (np.arange((m - 1) * P) + 0.5) / P
        samples = []
        for l in lis:
            t = np.interp(u, np.arange(m), anchors[l])
            samples.append(R[np.clip((t / fs).astype(int), 0, len(R) - 1)])
        M = np.median(samples, 0) if MEDIAN else np.mean(samples, 0)
        for l in lis:
            A = anchors[l]
            f0, f1 = int(A[0] / fs), min(int(A[-1] / fs), len(R))
            for f in range(f0, f1):
                k = int(np.interp((f + 0.5) * fs, A, np.arange(m)) * P)
                out[f] = (1 - a) * R[f] + a * M[min(k, len(M) - 1)]
    return out


SHIFT = float(os.environ.get("SHIFT", "0"))   # move each beat's window by this many seconds
SKIP = float(os.environ.get("SKIP", "0"))     # leave out this share of the start of each beat


def beat_avg(R, fs, beats):
    end = len(R) * fs
    bounds = [0.0] + [b for b in beats if 0 < b < end] + [end]
    centers = (np.arange(len(R)) + 0.5) * fs
    B, spans = [], []
    for x, y in zip(bounds, bounds[1:]):
        lo, hi = x + SHIFT + SKIP * (y - x), y + SHIFT
        m = (centers >= lo) & (centers < hi)
        if not m.any():
            m = (centers >= x) & (centers < y)
        if m.any():
            B.append(R[m].mean(0)); spans.append((x, y))
    return np.array(B), spans


def bass_bonus(slug, fs, spans, w, inv=0.0):
    if w <= 0:
        return 0
    bc = np.load(f"{S}/results/{slug}/bass-chroma.npy")
    chroma, energy = bc[:, :12], bc[:, 12]
    centers = (np.arange(len(bc)) + 0.5) * fs
    rows, es = [], []
    for x, y in spans:
        m = (centers >= x) & (centers < y)
        if not m.any():
            rows.append(np.full(12, 1 / 12)); es.append(0); continue
        e = energy[m]
        rows.append((chroma[m] * e[:, None]).sum(0) / (e.sum() + 1e-9)); es.append(e.mean())
    rows, es = np.array(rows), np.array(es)
    on = es > np.percentile(es, 20)
    bonus = np.zeros((len(spans), 37))
    for c in range(36):
        r, q = c // 3, c % 3
        third = (r + (3 if q == 1 else 4)) % 12
        v = rows[:, r] + inv * (rows[:, third] + rows[:, (r + 7) % 12])
        bonus[:, c] = w * np.log(0.05 + v)
    bonus[:, 36] = w * np.log(0.05 + (1 + 2 * inv) / 12)
    bonus[~on] = 0
    return bonus


def decode(slug, sources=("mix",), bass_w=0.0, repeat_a=0.0, inv=0.0):
    d = f"{S}/results/{slug}"
    beats_json = json.load(open(f"{d}/chords.json"))
    beats, downs = beats_json["beats"], set(beats_json["downbeats"])
    Rs = []
    for s in sources:
        R, fs = load_R(slug, s)
        Rs.append(R)
    n = min(len(r) for r in Rs)
    R = np.mean([r[:n] for r in Rs], 0)
    R = repeat_average(slug, R, fs, repeat_a)
    B, spans = beat_avg(R, fs, beats)
    best = None
    tot = B.sum(0)
    for minor in (False, True):
        for t in range(12):
            kc = key_chords(t, minor)
            score = sum(tot[c] for c, k in kc.items() if k == "key") + 0.5 * tot[t * 3 + (1 if minor else 0)]
            if best is None or score > best[0]:
                best = (score, t, minor, kc)
    _, tonic, minor, kc = best
    prior = np.array([PRIOR[kc.get(c, "other")] for c in range(36)] + [1.0])
    E = np.log(B + 1e-4) + np.log(prior) + bass_bonus(slug, fs, spans, bass_w, inv)
    T, C = len(B), 37
    INF = -1e18
    score = np.full((T, 2, C), INF)
    back = np.zeros((T, 2, C, 2), dtype=int)
    score[0, 0] = E[0]
    eye = np.eye(C, dtype=bool)
    for i in range(1, T):
        lam = CHANGE_DOWN if any(abs(spans[i][0] - x) < 0.05 for x in downs) else CHANGE
        prev_short, prev_long = score[i - 1, 0], score[i - 1, 1]
        score[i, 1] = np.maximum(prev_short, prev_long) + E[i]
        back[i, 1, :, 0] = np.where(prev_short >= prev_long, 0, 1)
        back[i, 1, :, 1] = np.arange(C)
        L = np.where(eye, INF, (prev_long - lam)[None, :])
        Sh = np.where(eye, INF, (prev_short - lam - SHORT)[None, :])
        jl, js = L.argmax(1), Sh.argmax(1)
        vl, vs = L[np.arange(C), jl], Sh[np.arange(C), js]
        use_l = vl >= vs
        score[i, 0] = np.where(use_l, vl, vs) + E[i]
        back[i, 0, :, 0] = np.where(use_l, 1, 0)
        back[i, 0, :, 1] = np.where(use_l, jl, js)
    st = np.unravel_index(int(score[-1].argmax()), (2, C))
    path = [0] * T
    k, c = int(st[0]), int(st[1])
    for i in range(T - 1, -1, -1):
        path[i] = c
        if i:
            k, c = back[i, k, c]
            k, c = int(k), int(c)
    segs = []
    for (a, b), c in zip(spans, path):
        if segs and segs[-1][2] == NAMES[c]:
            segs[-1][1] = b
        else:
            segs.append([a, b, NAMES[c]])
    per_beat = []
    for (a, b), row, c in zip(spans, B, path):
        top = np.argsort(row)[::-1][:3]
        per_beat.append({"t": round(a, 3), "down": any(abs(a - x) < 0.05 for x in downs),
                         "chosen": NAMES[c], "top": [[NAMES[j], round(float(row[j]), 2)] for j in top]})
    return {"key": {"tonic": ROOTS[tonic], "minor": minor}, "segments": [[round(a, 3), round(b, 3), l] for a, b, l in segs],
            "beats": beats, "downbeats": sorted(downs), "per_beat": per_beat}


# ---- quick measure on time, for comparing settings: a sheet chord on a sung line is right
# if the same triad sounds within one beat of the time its letter is sung.
def triad_of(name):
    if name == "N":
        return None
    r = name[:2] if len(name) > 1 and name[1] in "#b" else name[:1]
    return (PC[r] % 12, name[len(r):].startswith("m") and not name[len(r):].startswith("maj"))


_EV = {}


def sheet_events(slug):
    if slug in _EV:
        return _EV[slug]
    d = f"{S}/results/{slug}"
    if not os.path.isfile(f"{d}/expected-moved.json"):  # written by check-answers.ts, a later step
        return []
    al = json.load(open(f"{d}/align.json"))
    exp = [l for s in json.load(open(f"{d}/expected-moved.json"))["sections"] for l in s["lines"] if l["text"].strip()]
    words = {}
    for w in al["mms"]:
        words.setdefault(w["line"], []).append(w)
    ev = []
    for li, l in enumerate(exp):
        for c in l["chords"]:
            t = None
            for w in words.get(li, []):
                if w["start"] <= c["at"] < w["end"]:
                    t = (w["chars"].get(str(c["at"] - w["start"])) or next(iter(w["chars"].values())))[0]; break
            if t is None:
                nxt = [w for w in words.get(li, []) if w["start"] >= c["at"]]
                t = nxt[0]["t0"] if nxt else (words[li][-1]["t1"] if words.get(li) else None)
            if t is not None:
                ev.append((t, triad_of(c["root"] + (c.get("suffix") or ""))))
    _EV[slug] = ev
    return ev


def right(out, slug, tol_beats=1):
    segs, beats = out["segments"], out["beats"]
    bi = np.array(beats)
    n = ok = 0
    for t, want in sheet_events(slug):
        k = int(np.searchsorted(bi, t))
        lo = beats[max(0, k - 1 - tol_beats)] if beats else t - 0.5
        hi = beats[min(len(beats) - 1, k + tol_beats)] if beats else t + 0.5
        lo, hi = min(lo, t), max(hi, t)
        got = {triad_of(l) for a, b, l in segs if a < hi and b > lo}
        n += 1; ok += want in got
    return ok, max(n, 1)


SLUGS = sorted(s for s in os.listdir(f"{S}/results") if os.path.isfile(f"{S}/results/{s}/chordmini-probs.npy"))

if __name__ == "__main__":
    mode = sys.argv[2] if len(sys.argv) > 2 else "grid"
    if mode == "grid":
        combos = []
        for src in (("mix",), ("inst",), ("nodrums",), ("mix", "inst"), ("mix", "inst", "nodrums")):
            for w in (0, 0.5, 1.0):
                for a in (0, 0.5, 0.8):
                    combos.append((src, w, a, 0.0))
        combos += [(("mix", "inst", "nodrums"), w, a, 0.5) for w in (0.5, 1.0) for a in (0, 0.5, 0.8)]
        for src, w, a, inv in combos:
            per = [right(decode(s, src, w, a, inv), s) for s in SLUGS]
            ok, n = sum(p[0] for p in per), sum(p[1] for p in per)
            nchords = 0
            print(f"{'+'.join(src):18} bass {w:3} inv {inv:3} repeats {a:3}  {ok}/{n} = {ok / n:.1%}   "
                  + " ".join(f"{p[0] / p[1]:.0%}" for p in per), flush=True)
    else:
        src, w, a = tuple(sys.argv[3].split("+")), float(sys.argv[4]), float(sys.argv[5])
        inv = float(sys.argv[6]) if len(sys.argv) > 6 else 0.0
        for s in SLUGS:
            out = decode(s, src, w, a, inv)
            json.dump(out, open(f"{S}/results/{s}/chords3.json", "w"), indent=0)
            ok, n = right(out, s)
            print(f"{s:36} {out['key']}  right {ok}/{n}  chords {sum(1 for x in out['segments'] if x[2] != 'N')}")
