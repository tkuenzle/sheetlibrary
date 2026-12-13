"""Round 2: place the per-beat chords on the aligned lyrics and write a photo answer. Throwaway.

usage: place.py <work dir> <aligner: mms|de> [<chord source: mix|instrumental>]
Writes results/<slug>/answer-<aligner>.txt (photo answer format) and placement-<aligner>.json.

Rules (design.md):
- Chord starts snap to the nearest beat; chords that shrink to nothing are dropped,
  and a chord the same as the one before is merged into it.
- A chord goes on the first letter of the syllable sung when it starts (starting up to
  TOL early counts, since singers start a syllable a little before the beat).
- In a short gap between words, it goes on the next word. At the end of a line, it goes
  on the next line's first word if that starts within a beat, else after the line.
- In a long gap (more than LONG s without singing), such as an intro, chords become a
  line of chords only before the next lyric line, or after the last line at the end.
"""
import json, os, sys
import pyphen

S, ALIGNER = sys.argv[1], sys.argv[2]
SOURCE = sys.argv[3] if len(sys.argv) > 3 else "mix"
ROUND = os.environ.get("ROUND", "3")
TOL = 0.15
LONG = 4.0
VOWELS = set("aeiouyäöüàéèAEIOUYÄÖÜ")
hy = pyphen.Pyphen(lang="de_CH", left=1, right=1)

SUFFIX = {"maj": "", "min": "m", "dim": "dim", "aug": "aug", "min6": "m6", "maj6": "6", "min7": "m7",
          "minmaj7": "mMaj7", "maj7": "maj7", "7": "7", "dim7": "dim7", "hdim7": "m7b5",
          "sus2": "sus2", "sus4": "sus4"}


def chord_text(label):
    root, _, q = label.partition(":")
    return root + SUFFIX[q or "maj"]


def syllable_starts(word):
    """Indexes in the word where a syllable starts. Pieces without a vowel join the one before."""
    cuts = [0] + hy.positions(word) + [len(word)]
    starts = []
    for a, b in zip(cuts, cuts[1:]):
        if not starts or any(c in VOWELS for c in word[a:b]):
            starts.append(a)
    return starts


def snap(t, beats):
    if not beats:
        return t
    return min(beats, key=lambda b: abs(b - t))


def lyric_structure(slug):
    """Sections of the pasted lyrics: (label or None, [line texts])."""
    sections, cur = [], None
    for line in open(f"{S}/lyrics/{slug}.txt", encoding="utf-8").read().split("\n"):
        if line.startswith("[") and line.endswith("]"):
            cur = (line[1:-1], []); sections.append(cur)
        elif not line.strip():
            cur = None
        else:
            if cur is None:
                cur = (None, []); sections.append(cur)
            cur[1].append(line)
    return sections



FLAT_MAJOR = {"F", "A#", "D#", "G#", "C#"}
FLAT_MINOR = {"D", "G", "C", "F", "A#", "D#"}
TO_FLAT = {"C#": "Db", "D#": "Eb", "F#": "Gb", "G#": "Ab", "A#": "Bb"}


def spell(label, key):
    if label == "N":
        return label
    flat = key["tonic"] in (FLAT_MINOR if key["minor"] else FLAT_MAJOR)
    root = label[:2] if len(label) > 1 and label[1] == "#" else label[:1]
    return (TO_FLAT.get(root, root) if flat else root) + label[len(root):]


def bar_chords(segs, downs, g0, g1):
    """The chords of a part without singing, from g0 to g1: per bar the chord that lasts
    longest in it, the same chord in a row once, an exact repeat as xN."""
    bars = [d for d in downs if g0 - 0.05 <= d < g1 - 0.2]
    edges = sorted(set([g0] + bars + [g1]))
    seq = []
    for a, b in zip(edges, edges[1:]):
        if b - a < 0.3:
            continue
        cover = {}
        for s0, s1, l in segs:
            o = min(b, s1) - max(a, s0)
            if o > 0 and l != "N":
                cover[l] = cover.get(l, 0) + o
        if cover:
            c = max(cover, key=cover.get)
            if not seq or seq[-1] != c:
                seq.append(c)
    if not seq:
        return ""
    for p in range(1, len(seq) // 2 + 1):
        if len(seq) % p == 0 and seq == seq[:p] * (len(seq) // p):
            return " ".join(f"[{c}]" for c in seq[:p]) + f" x{len(seq) // p}"
    return " ".join(f"[{c}]" for c in seq)

def place(slug):
    al = json.load(open(f"{S}/results/{slug}/align.json", encoding="utf-8"))
    ch = json.load(open(f"{S}/results/{slug}/chords{ROUND}.json"))
    words, beats, downs = al[ALIGNER], ch["beats"], ch["downbeats"]
    key = ch["key"]
    segs = [(a, b, spell(l, key)) for a, b, l in ch["segments"]]
    lines = al["lines"]

    # Timed chords, snapped and merged.
    chords = [(a, l) for a, b, l in segs if l != "N"]

    # Syllable start times per word, from the aligned letters.
    sylls = []  # (time, line, char index in line)
    for w in words:
        for s in syllable_starts(w["text"]):
            times = [w["chars"][str(i)][0] for i in range(s, len(w["text"])) if str(i) in w["chars"]]
            if times:
                sylls.append((times[0], w["line"], w["start"] + s))
    sylls.sort()

    beat = (beats[-1] - beats[0]) / (len(beats) - 1) if len(beats) > 1 else 0.5
    at = {i: [] for i in range(len(lines))}       # line -> [(pos, chord)]
    only = {}                                      # line index (or "end") -> [chords]
    gaps = {}                                      # line index (or "end") -> [start, end]
    placement = []
    for t, name in chords:
        prev = [s for s in sylls if s[0] <= t + TOL]
        nxt = [s for s in sylls if s[0] > t + TOL]
        p = prev[-1] if prev else None
        n = nxt[0] if nxt else None
        # Is a word being sung at t? The previous syllable's word must not have ended yet.
        sung, p_end = False, None
        if p:
            w = next(w for w in words if w["line"] == p[1] and w["start"] <= p[2] < w["end"])
            p_end = w["t1"]
            # A word stretched over a long time is an alignment gone wrong, usually where
            # the lyrics leave out a repeat: more than LONG s after its last letter before t,
            # nobody is singing it any more.
            last = max(c[0] for c in w["chars"].values() if c[0] <= t + TOL)
            sung = t < p_end + 0.05 and t - last <= LONG
        end_of = lambda line: (line, len(lines[line]))
        if p and sung:
            where, how = (p[1], p[2]), "sung"
        elif n is None:
            where, how = (end_of(p[1]), "end of line") if p and t - p_end < LONG else (None, "no singing")
        elif n[0] - t > LONG or (p and not sung and t < p_end):
            where, how = None, "no singing"
        elif p and n[1] == p[1]:
            where, how = (n[1], n[2]), "gap, next word"
        elif n[0] - t <= beat * 1.5:
            where, how = (n[1], n[2]), "next line"
        elif p:
            where, how = end_of(p[1]), "end of line"
        else:
            where, how = None, "no singing"
        if where:
            at[where[0]].append((where[1], name))
        else:
            k = n[1] if n else "end"
            g = gaps.setdefault(k, [t, n[0] if n else segs[-1][1]])
            g[0] = min(g[0], t)
        placement.append({"t": t, "chord": name, "how": how, "where": where})

    # Parts without singing: one chord per bar, an exact repeat written once.
    for k, (g0, g1) in gaps.items():
        only[k] = bar_chords(segs, downs, g0, g1)

    # Write the photo answer, section by section.
    out, li = [], 0
    for label, sec_lines in lyric_structure(slug):
        out.append(f"{{start_of_verse: {label}}}" if label else "{start_of_verse}")
        for text in sec_lines:
            assert text.strip() == lines[li].strip(), (text, lines[li])
            if li in only and only[li]:
                out.append(only[li])
            s, last = "", 0
            for pos, name in sorted(at[li], key=lambda x: x[0]):
                s += lines[li][last:pos] + f"[{name}]"
                last = pos
            out.append(s + lines[li][last:])
            li += 1
        if li == len(lines) and only.get("end"):
            out.append(only["end"])
        out.append("{end_of_verse}")
    d = f"{S}/results/{slug}"
    open(f"{d}/answer{ROUND}-{ALIGNER}.txt", "w", encoding="utf-8").write("\n".join(out) + "\n")
    json.dump(placement, open(f"{d}/placement{ROUND}-{ALIGNER}.json", "w"), ensure_ascii=False, indent=0)
    hows = {}
    for p in placement:
        hows[p["how"]] = hows.get(p["how"], 0) + 1
    return len(chords), hows


for slug in sorted(os.listdir(f"{S}/results")):
    if os.path.isfile(f"{S}/results/{slug}/chords{ROUND}.json"):
        n, hows = place(slug)
        print(f"{slug:38} {ALIGNER:3} chords {n:3}  " + "  ".join(f"{k}: {v}" for k, v in sorted(hows.items())))
