"""Pick chords across the whole recording, retaining the original beat scores."""

import re
from collections import Counter, defaultdict
from dataclasses import dataclass

import numpy as np

SHARPS = "C C# D D# E F F# G G# A A# B".split()
FLATS = "C Db D Eb E F Gb G Ab A Bb B".split()
SUFFIX = ("", "m", "7")
SILENCE = 36


@dataclass
class Beat:
    start: float
    end: float
    chosen: int
    scores: np.ndarray


def vocabulary(labels):
    # Fold ChordMini's 170 classes into major, minor and seventh on each root.
    mapping = np.zeros((len(labels), 37))
    for i, label in enumerate(labels):
        root, _, quality = label.partition(":")
        if root in ("N", "X"):
            index = SILENCE
        else:
            pitch = SHARPS.index(root) if root in SHARPS else FLATS.index(root)
            minor = quality.startswith(("min", "dim", "hdim"))
            index = pitch * 3 + (2 if quality == "7" else int(minor))
        mapping[i, index] = 1
    return mapping


def combine(data):
    # Near a half-semitone, listeners can disagree on which way to round.
    # Use the untuned mix only to settle that question, never as a fourth vote.
    mapping = vocabulary(data["labels"])
    reference = (data["reference"] @ mapping)[:, :36].sum(0)
    tracks = []
    for name in ("mix", "instrumental", "band"):
        track = data[name] @ mapping
        total = track[:, :36].sum(0)
        shift = max((-3, 0, 3), key=lambda n: np.roll(total, n) @ reference)
        track[:, :36] = np.roll(track[:, :36], shift, axis=1)
        tracks.append(track)
    size = min(map(len, tracks))
    return np.mean([track[:size] for track in tracks], axis=0)


def average_repeats(scores, frame, lines, words):
    """Blend matching lines of labeled parts, lining them up word by word."""
    timed = defaultdict(list)
    for word in words:
        timed[word["line"]].append(word)
    groups = defaultdict(list)
    for i, line in enumerate(lines):
        if "label" in line:
            label = re.sub(r"[\s\d.]+$", "", line["label"] or "").lower()
            first = i
        if not label or not timed[i]:
            continue
        last = timed[i][-1]["t1"]
        following = timed[i + 1]
        end = (
            following[0]["t0"]
            if following and following[0]["t0"] < last + 3
            else last + 1
        )
        starts = [w["t0"] for w in timed[i]]
        groups[label, i - first].append(starts + [max(end, starts[-1] + 0.2)])

    out = scores.copy()
    for group in groups.values():
        if len(group) < 2:
            continue
        count = Counter(map(len, group)).most_common(1)[0][0]
        group = [a for a in group if len(a) == count]
        duration = np.median([a[-1] - a[0] for a in group])
        # Leave out missing repeats and verses with no accompaniment.
        group = [
            a
            for a in group
            if 0.75 * duration <= a[-1] - a[0] <= 1.33 * duration
            and a[0] < len(scores) * frame
            and scores[int(a[0] / frame) : int(a[-1] / frame) + 1, SILENCE].mean() < 0.5
        ]
        if len(group) < 2:
            continue
        positions = (np.arange((count - 1) * 8) + 0.5) / 8
        indices = np.arange(count)
        samples = []
        for times in group:
            offsets = np.interp(positions, indices, times) / frame
            samples.append(scores[np.clip(offsets.astype(int), 0, len(scores) - 1)])
        median = np.median(samples, axis=0)
        for times in group:
            rows = np.arange(
                int(times[0] / frame), min(int(times[-1] / frame), len(scores))
            )
            at = np.interp((rows + 0.5) * frame, times, indices) * 8
            out[rows] = (
                scores[rows] + median[np.minimum(at.astype(int), len(median) - 1)]
            ) / 2
    return out


def key_and_prior(total):
    # Relative root and quality. Diatonic chords weigh most, secondary
    # dominants next. A chord outside the key is still possible.
    major = [(0, 0), (2, 1), (4, 1), (5, 0), (7, 0), (7, 2), (9, 1)]
    minor = [(0, 1), (5, 1), (7, 1), (7, 0), (7, 2), (3, 0), (8, 0), (10, 0)]
    best = -1
    for is_minor, chords in ((False, major), (True, minor)):
        for tonic in range(12):
            indices = [(tonic + root) % 12 * 3 + q for root, q in chords]
            value = total[indices].sum() + 0.5 * total[indices[0]]
            if value > best:
                best = value
                secondary = [10, 3, 5, 0] if is_minor else [2, 4, 9, 0, 11]
                prior = np.full(37, 0.35)
                prior[[(tonic + r) % 12 * 3 + 2 for r in secondary]] = 0.7
                prior[indices] = prior[SILENCE] = 1
                flat = tonic in ({2, 7, 0, 5, 10, 3} if is_minor else {5, 10, 3, 8, 1})
                notes = FLATS if flat else SHARPS
                key = {"tonic": notes[tonic], "minor": is_minor}
    return key, notes, prior


def path(evidence, starts, downbeats):
    """Viterbi with two states per chord: just started, or held at least twice."""
    initial = np.full((2, 37), -np.inf)
    initial[0] = evidence[0]
    short, held = initial
    back = np.zeros((len(starts), 2, 37), dtype=int)
    for i in range(1, len(starts)):
        cost = 1 if any(abs(starts[i] - d) < 0.05 for d in downbeats) else 2
        # An extra cost of two for leaving after a single beat.
        change = np.maximum(held, short - 2)
        candidates = np.tile(change, (37, 1))
        np.fill_diagonal(candidates, -np.inf)
        previous = candidates.argmax(axis=1)
        back[i, 0] = previous + 37 * (held[previous] >= short[previous] - 2)
        back[i, 1] = np.arange(37) + 37 * (held > short)
        short, held = (
            change[previous] - cost + evidence[i],
            np.maximum(held, short) + evidence[i],
        )
    state = np.argmax([short, held])
    result = []
    for step in reversed(back):
        result.append(int(state % 37))
        state = step.flat[state]
    return result[::-1]


def decode(data, rhythm, lines, words):
    frame = float(data["frame"])
    scores = average_repeats(combine(data), frame, lines, words)
    bass = data["bass"]
    end = len(scores) * frame
    bounds = [0, *(b for b in rhythm["beats"] if 0 < b < end), end]
    spans, rows, roots, energy = [], [], [], []
    for start, stop in zip(bounds, bounds[1:]):
        lo, hi = np.ceil(np.array([start, stop]) / frame - 0.5).astype(int)
        if hi <= lo:
            continue
        spans.append((start, stop))
        rows.append(scores[lo:hi].mean(0))
        samples = bass[lo:hi]
        weights = samples[:, 12]
        roots.append(
            (samples[:, :12] * weights[:, None]).sum(0) / (weights.sum() + 1e-9)
        )
        energy.append(weights.mean() if len(weights) else 0)
    key, notes, prior = key_and_prior(np.sum(rows, axis=0))
    bonus = np.log(
        0.05
        + np.column_stack([np.repeat(roots, 3, axis=1), np.full(len(rows), 1 / 12)])
    )
    bonus[np.asarray(energy) <= np.percentile(energy, 20)] = 0
    evidence = np.log(np.asarray(rows) + 1e-4) + np.log(prior) + bonus
    chosen = path(evidence, [s for s, _ in spans], rhythm["downbeats"])
    return (
        key,
        notes,
        [
            Beat(a, b, c, row)
            for (a, b), c, row in zip(spans, chosen, rows, strict=True)
        ],
    )
