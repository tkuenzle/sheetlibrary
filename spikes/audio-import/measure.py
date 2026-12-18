"""Where do the remaining chord mistakes come from? For each chord on a sung line of the sheet
(moved to the recording's key): its time from MMS's alignment (diagnostic rows only), the chord sounding there in each answer
(ignoring which syllable it sits on), and what ChordMini itself heard over the stretch the sheet holds it.
Compared as triads (root + major/minor; dim counted as minor). usage: measure.py <work dir> [answer name ...]"""
import json, os, re, sys, collections
import numpy as np
S = sys.argv[1]
TOL = int(os.environ.get("TOL", "8"))
NAMES = {n: n for n in (sys.argv[2:] or ["answer2-mms", "answer2-mms-claude"])}
PC = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
PC.update({"Db": 1, "Eb": 3, "Gb": 6, "Ab": 8, "Bb": 10, "Cb": 11, "Fb": 4, "E#": 5, "B#": 0})

def triad(root, suffix):
    s = suffix or ""
    minor = s.startswith("m") and not s.startswith("maj") or s.startswith("dim") or s.startswith("min")
    return (PC[root], minor)

def lab_triad(l):
    if l in ("N", "X"): return None
    r, _, q = l.partition(":")
    return (PC[r], q.startswith(("min", "dim", "hdim")))

def kind(got, want):
    if got is None: return "no chord"
    if got == want: return "right"
    d = (got[0] - want[0]) % 12
    if d == 0: return "major/minor swapped"
    if (not want[1] and got[1] and d == 9) or (want[1] and not got[1] and d == 3): return "relative (C vs Am)"
    if (not want[1] and got[1] and d == 4) or (want[1] and not got[1] and d == 8): return "shares two notes (C vs Em)"
    if d in (5, 7): return "a fifth off"
    return "other"

def sung(sheet, lyrics=None):
    lines = [l for s in sheet["sections"] for l in s["lines"] if l["text"].strip()]
    if lyrics is not None and len(lines) != len(lyrics):
        # The reader can leave a repeat count as the only text on an instrumental line.
        lines = [l for l in lines if not re.fullmatch(r"x\d+", l["text"].strip())]
    if lyrics is not None and [l["text"] for l in lines] != lyrics:
        raise ValueError("Answer lines do not match the aligned lyrics")
    return lines

def sounding(lines, li, at):
    for j in range(li, -1, -1):
        cs = [c for c in lines[j]["chords"] if j < li or c["at"] <= at]
        if cs: return triad(cs[-1]["root"], cs[-1].get("suffix"))
    return None

tot = {k: collections.Counter() for k in list(NAMES) + ["model", "top3"]}
per = {}
for slug in sorted(os.listdir(f"{S}/results")):
    d = f"{S}/results/{slug}"
    if not all(os.path.isfile(f"{d}/{f}-sheet.json") for f in NAMES.values()): continue
    al = json.load(open(f"{d}/align.json"))
    exp = sung(json.load(open(f"{d}/expected-moved.json")))
    ans = {k: sung(json.load(open(f"{d}/{f}-sheet.json")), al["lines"]) for k, f in NAMES.items()}
    probs = np.load(f"{d}/chordmini-probs.npy"); meta = json.load(open(f"{d}/chordmini-meta.json"))
    labs = [lab_triad(l) for l in meta["labels"]]
    keys = sorted({t for t in labs if t}); idx = {t: i for i, t in enumerate(keys)}
    red = np.zeros((probs.shape[0], len(keys)))
    for j, t in enumerate(labs):
        if t: red[:, idx[t]] += probs[:, j]
    words = collections.defaultdict(list)
    for w in al["mms"]: words[w["line"]].append(w)
    def time(li, at):
        for w in words[li]:
            if w["start"] <= at < w["end"]:
                c = w["chars"].get(str(at - w["start"])) or next(iter(w["chars"].values()))
                return c[0]
        nxt = [w for w in words[li] if w["start"] >= at]
        return nxt[0]["t0"] if nxt else (words[li][-1]["t1"] if words[li] else None)
    events = []
    for li, l in enumerate(exp):
        for c in l["chords"]:
            events.append((time(li, c["at"]), li, c))
    events = [e for e in events if e[0] is not None]
    c_ = {k: collections.Counter() for k in tot}
    for i, (t, li, c) in enumerate(events):
        want = triad(c["root"], c.get("suffix"))
        t1 = min(events[i + 1][0] if i + 1 < len(events) else t + 4, t + 6)
        if t1 <= t + 0.2: t1 = t + 0.5
        f0, f1 = int(t / meta["frame_s"]), max(int(t1 / meta["frame_s"]), int(t / meta["frame_s"]) + 1)
        m = red[f0:f1].mean(0); order = np.argsort(-m)
        c_["model"][kind(keys[order[0]], want)] += 1
        c_["top3"]["right" if want in [keys[o] for o in order[:3]] else "not in top 3"] += 1
        for k in NAMES:
            # ignore which syllable: right if the chord sounds anywhere within 8 letters of the sheet's place
            near = [sounding(ans[k], li, max(0, c["at"] + o)) for o in range(-TOL, TOL + 1)]
            c_[k][kind(want if want in near else sounding(ans[k], li, c["at"]), want)] += 1
    per[slug] = c_
    for k in tot: tot[k] += c_[k]

n = sum(tot["model"].values())
print(f"{n} chords on sung lines, {len(per)} song{'s' if len(per) != 1 else ''}\n")
for k, name in [(k, k) for k in NAMES] + [("model", "ChordMini on the mix alone, told where each sheet chord starts and ends"), ("top3", "...right chord among its top 3")]:
    print(f"{name}:"); print("   " + ", ".join(f"{v} {kk}" for kk, v in tot[k].most_common()))
print("\nright per song: " + " / ".join(NAMES))
for s, c_ in per.items():
    n = sum(c_["model"].values())
    print(f"  {s:36} n={n:3}  " + " ".join(f"{c_[k]['right']/n:4.0%}" for k in NAMES))
