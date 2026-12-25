"""Match sung lines. Passage matching shares the vocal features with the
other methods, which only the private benchmark uses."""

from dataclasses import dataclass
from difflib import SequenceMatcher

import numpy as np


@dataclass(frozen=True)
class Match:
    start: int
    end: int
    line: int
    score: float


def choose(lines, candidates, change=None):
    """Best non-overlapping sequence. A supplied line may lack evidence.

    At each boundary keep the best path for each count of supplied lines
    consumed. An insertion doesn't consume one and must pay for itself.
    """
    by_end = {}
    for m in candidates:
        by_end.setdefault(m.end, []).append(m)
    best = [(0.0, ()) for _ in range(len(lines) + 1)]
    history = {}
    for t in sorted(set(by_end) | {m.start for m in candidates}):
        best = best.copy()
        for m in by_end.get(t, []):
            before = history[m.start]
            for i, (value, path) in enumerate(before):
                if i == m.line and value + m.score > best[i + 1][0] + 1e-8:
                    best[i + 1] = (value + m.score, path)
                if value + m.score - 0.55 >= best[i][0] - 1e-8:
                    best[i] = (value + m.score - 0.55, (*path, (i, m)))
        for i in range(len(lines)):
            if best[i][0] > best[i + 1][0]:
                best[i + 1] = best[i]
        history[t] = best
    output, added = [], []
    cursor = 0
    for index, m in best[-1][1]:
        output.extend(lines[cursor:index])
        cursor = index
        line = lines[m.line].copy()
        if change:
            line["text"] = change(m, line["text"])
        added.append(len(output))
        output.append(line)
    output.extend(lines[cursor:])
    return output, added


def clean(word):
    return "".join(c for c in word.lower() if c.isalpha())


def transcribe(scores, vocabulary):
    """Greedy CTC decode. Keep each word's first frame and mean confidence."""
    words = []
    previous = None
    for t, token in enumerate(scores.argmax(axis=1)):
        if previous == token:
            continue
        previous = token
        if token >= len(vocabulary):
            continue
        piece = vocabulary[token]
        if not words or piece.startswith("▁"):
            words.append((t, [], []))
        words[-1][1].append(piece.lstrip("▁"))
        words[-1][2].append(np.exp(scores[t, token]))
    return tuple(
        (t, clean("".join(parts)), float(np.mean(confidence)))
        for t, parts, confidence in words
        if clean("".join(parts))
    )


def free(evidence, lines, baseline):
    transcript = evidence.transcript
    candidates = []
    for i, line in enumerate(lines):
        target = clean(line["text"])
        if not target:
            continue
        for start in range(len(transcript)):
            heard = ""
            for j in range(start, len(transcript)):
                heard += transcript[j][1]
                if len(heard) > len(target) * 1.6:
                    break
                if len(heard) < len(target) * 0.5:
                    continue
                score = SequenceMatcher(None, target, heard, autojunk=False).ratio()
                score -= 0.2 * abs(len(heard) / len(target) - 1)
                if score >= 0.4:
                    candidates.append(Match(start, j + 1, i, score))

    def change(m, text):
        return " ".join(w for _, w, _ in transcript[m.start : m.end])

    return choose(lines, candidates, change)


def variation(text, heard, vocabulary):
    """Trust an edit between matching words or a clear alternate word."""
    original = text.split()
    keys = [clean(w) for w in original]
    actual = [clean(w) for w, _ in heard]
    matcher = SequenceMatcher(None, keys, actual, autojunk=False)
    if not any(block.size for block in matcher.get_matching_blocks()):
        return text
    result = []
    for op, i, j, a, b in matcher.get_opcodes():
        known = all(w in vocabulary for w in actual[a:b])
        strong = all(p > 0.85 for _, p in heard[a:b])
        if op == "delete" and i and j < len(keys) and j == i + 1:
            continue
        if (
            op in ("insert", "replace")
            and b == a + 1
            and j - i <= 1
            and (strong or (known and heard[a][1] > 0.45))
        ):
            result.append(vocabulary.get(actual[a], heard[a][0]))
        else:
            result.extend(original[i:j])
    return " ".join(result)


def token_matches(scores, ids, line, frame):
    """Local CTC alignment: start anywhere, charge for unmatched tokens.

    A blank frame can wait between tokens. Cap the reward for any single
    confident token so that a shared word alone cannot explain a whole line.
    """
    if not ids:
        return []
    size = 2 * len(ids) + 1
    states = np.full(size, -1, dtype=int)
    states[1::2] = ids
    skip = np.zeros(size, dtype=bool)
    skip[3::2] = np.diff(ids) != 0
    prev = np.full(size, -np.inf)
    prev[0] = 0
    starts = np.zeros(size, dtype=int)
    ends = []
    indices = np.arange(size)
    evidence = scores[:, states]
    # Compare with the strongest prediction, including the blank. Scores
    # are log probabilities. Allow weak tokens in dialect pronunciations.
    weight = np.clip(1 + (evidence - scores.max(axis=1, keepdims=True)) / 9, -1, 1)
    for t, row in enumerate(weight):
        starts[0] = t
        stay = prev - 0.012
        stay[::2] += (row[0] - 1) * 0.25
        stay[1::2] += np.minimum(0, row[1::2])
        one = np.roll(prev, 1)
        one[0] = -np.inf
        two = np.where(skip, np.roll(prev, 2), -np.inf)
        advance = np.maximum(one, two) + row
        advance[::2] -= 1
        step = np.where(advance > stay, 1 + (two > one), 0)
        starts = starts[indices - step]
        prev = np.maximum(stay, advance)
        prev[0] = 0
        if step[-2] and prev[-2] > 0:
            ends.append(Match(int(starts[-2]), t + 1, line, float(prev[-2] / len(ids))))
    # Keep the strongest end around each occurrence.
    peaks = []
    for m in sorted(ends, key=lambda m: -m.score):
        if all(abs(m.end - p.end) * frame > 0.7 for p in peaks):
            peaks.append(m)
    return peaks


def guided(evidence, lines, baseline):
    candidates = []
    vocabulary = {}
    for i, line in enumerate(lines):
        tokens = line["text"].split()
        vocabulary.update({clean(w): w for w in tokens if clean(w)})
        ids = evidence.encode(" ".join(filter(None, map(clean, tokens))))
        candidates.extend(token_matches(evidence.scores, ids, i, evidence.frame))

    def change(m, text):
        heard = [(w, p) for t, w, p in evidence.transcript if m.start <= t < m.end]
        return variation(text, heard, vocabulary)

    return choose(lines, candidates, change)


def examples(evidence, lines, baseline):
    """Usable vocal templates from the initial alignment of this input."""
    features = evidence.features
    for i in range(len(lines)):
        group = [w for w in baseline if w["line"] == i]
        if not group:
            continue
        start = round(group[0]["t0"] / evidence.frame)
        stop = round(group[-1]["t1"] / evidence.frame)
        size = stop - start
        if not 0.6 <= size * evidence.frame <= 12 or stop > len(features):
            continue
        sample = features[start:stop]
        active = np.linalg.norm(sample, axis=1).sum()
        if active < size * 0.5:
            continue
        yield i, start, stop, active


def fixed_matches(evidence, samples, minimum=0.45):
    """Slide the aligned vocal sound of each line over the whole song."""
    features = evidence.features
    for i, start, stop, active in samples:
        sample = features[start:stop]
        size = stop - start
        # Mean frame cosine similarity. Silence carries zero weight.
        scores = (
            sum(
                np.correlate(track, part, mode="valid")
                for track, part in zip(features.T, sample.T, strict=True)
            )
            / active
        )
        # Suppress overlapping detections of the same sung line.
        while scores.max() > minimum:
            j = int(scores.argmax())
            yield Match(j, j + size, i, float(scores[j]))
            scores[max(0, j - size + 1) : j + size] = 0


def vocal_matches(evidence, lines, baseline):
    samples = examples(evidence, lines, baseline)
    return choose(lines, list(fixed_matches(evidence, samples)))


def vocal_features(path, frame):
    import torch
    import torchaudio

    audio, rate = torchaudio.load(path)
    audio = torchaudio.functional.resample(audio.mean(0), rate, 16000)
    mel = torchaudio.transforms.MelSpectrogram(
        sample_rate=16000,
        n_fft=1024,
        hop_length=round(frame * 16000),
        n_mels=64,
        f_min=80,
        f_max=6500,
    )(audio).T
    power = mel.sum(dim=1)
    log = torch.log(mel + mel.max() * 1e-6 + 1e-10)
    log = log - log.mean(dim=1, keepdim=True)
    voiced = power > power.max() * 1e-4
    if voiced.any():
        log -= log[voiced].mean(dim=0)
    log[~voiced] = 0
    return torch.nn.functional.normalize(log, dim=1).numpy()
