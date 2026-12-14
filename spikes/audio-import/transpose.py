"""Find how far each recording is transposed from its sheet. Throwaway."""
import json, os, sys
from collections import Counter

PC = {"C": 0, "B#": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "Fb": 4, "F": 5, "E#": 5,
      "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11, "Cb": 11}


def sheet_chords(slug, S):
    e = json.load(open(f"{S}/dataset/songs/{slug}/expected.json", encoding="utf-8"))["content"]
    e = json.loads(e) if isinstance(e, str) else e
    return [ch for sec in e["sections"] for l in sec["lines"] for ch in l["chords"]], e.get("key")


def is_minor(suffix):
    s = suffix or ""
    return s.startswith("m") and not s.startswith("maj")


def btc_root(label):
    if label in ("N", "X"):
        return None
    root, _, q = label.partition(":")
    return PC[root], q.startswith("min") or q in ("dim", "hdim7", "dim7")


def shift_for(slug, S, source="mix"):
    chords, key = sheet_chords(slug, S)
    want = Counter((PC[c["root"]], is_minor(c.get("suffix"))) for c in chords)
    heard = Counter()
    for a, b, lab in json.load(open(f"{S}/results/{slug}/chords.json"))["chords"][source]:
        r = btc_root(lab)
        if r:
            heard[r] += b - a
    total = sum(heard.values())
    scores = []
    for k in range(12):
        sc = sum(n * heard[((pc + k) % 12, m)] / total for (pc, m), n in want.items()) / sum(want.values())
        scores.append((sc, k))
    scores.sort(reverse=True)
    return scores, key


if __name__ == "__main__":
    S = sys.argv[1]
    names = ["0", "+1", "+2", "+3", "+4", "+5", "+6 / -6", "-5", "-4", "-3", "-2", "-1"]
    out = {}
    for slug in sorted(os.listdir(f"{S}/results")):
        scores, key = shift_for(slug, S)
        (s1, k1), (s2, k2) = scores[0], scores[1]
        out[slug] = k1
        print(f"{slug:38} shift {names[k1]:>7} semitones  fit {s1:.2f}  (next {names[k2]} at {s2:.2f})  sheet key {key and key['tonic']}")
    json.dump(out, open(f"{S}/results/shifts.json", "w"), indent=1)
