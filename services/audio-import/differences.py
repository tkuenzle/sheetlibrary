"""Compare two timed performances without decoding words or seeing lyrics."""

import numpy as np


def sounds(log_probs, blank):
    """Keep one soft label distribution per nonblank CTC run."""
    if not len(log_probs):
        return np.empty((0, log_probs.shape[1] - 1))
    labels = log_probs.argmax(axis=1)
    starts = np.flatnonzero(np.r_[True, labels[1:] != labels[:-1]])
    peaks = []
    for start, stop in zip(starts, [*starts[1:], len(labels)], strict=True):
        label = labels[start]
        if label != blank:
            peaks.append(start + log_probs[start:stop, label].argmax())
    # Soften confident predictions, drop the blank and take square roots.
    # The dot product below then measures overlap between distributions.
    scores = np.delete(log_probs[peaks], blank, axis=1) / 2
    probs = np.exp(scores - scores.max(axis=1, keepdims=True))
    return np.sqrt(probs / probs.sum(axis=1, keepdims=True))


def distance(first, second, width):
    """Return the normalized edit cost and the worst stretch of the best path."""
    if not len(first) or not len(second):
        return None, None
    cost = 1 - np.clip(first @ second.T, 0, 1)
    offset = np.arange(len(second) + 1, dtype=float)
    rows = [offset]
    for i, costs in enumerate(cost):
        # Insertion cost is one. A prefix minimum covers any number of
        # consecutive insertions without looping over individual frames.
        row = rows[-1]
        nxt = np.r_[i + 1, np.minimum(row[:-1] + costs, row[1:] + 1)]
        rows.append(np.minimum.accumulate(nxt - offset) + offset)
    i, j = len(first), len(second)
    overall = float(rows[i][j] / max(i, j))
    edits = []
    while i and j:
        pair = rows[i - 1][j - 1] + cost[i - 1, j - 1]
        drop = rows[i - 1][j] + 1
        add = rows[i][j - 1] + 1
        if pair <= min(drop, add):
            edits.append(cost[i - 1, j - 1])
            i -= 1
            j -= 1
        elif drop <= add:
            edits.append(1)
            i -= 1
        else:
            edits.append(1)
            j -= 1
    edits.extend([1] * (i + j))
    width = min(width, len(edits))
    peak = np.convolve(edits, np.ones(width) / width, mode="valid").max()
    return overall, float(peak)


def compare(times, vocals, nemo, frame, phones):
    def clip(matrix, interval, step):
        a, b = interval
        return matrix[round(a / step) : round(b / step)]

    def measure(interval):
        mel = clip(vocals, interval, frame)
        return (
            mel[np.linalg.norm(mel, axis=1) > 0],
            sounds(clip(nemo, interval, frame), nemo.shape[1] - 1),
            sounds(clip(phones, interval, 0.02), 0),
        )

    results = []
    for source, repeat in times:
        a, b = measure(source), measure(repeat)
        lengths = [end - start for start, end in (source, repeat)]
        scores = {"duration": 1 - min(lengths) / max(lengths)}
        # About half a second of vocals, three word fragments or four phones.
        # The latter two windows span a variable amount of time.
        for i, (name, width) in enumerate(
            (("vocals", round(0.5 / frame)), ("nemo", 3), ("xlsr", 4))
        ):
            scores[name], scores[name + "Peak"] = distance(a[i], b[i], width)
        results.append(scores)
    return results


def phonemes(path):
    import torch
    import torchaudio
    from transformers import Wav2Vec2ForCTC

    model = Wav2Vec2ForCTC.from_pretrained("/xlsr", local_files_only=True).cuda().eval()
    samples, rate = torchaudio.load(path)
    audio = torchaudio.functional.resample(samples.mean(0), rate, 16000).cuda()
    audio = (audio - audio.mean()) / (audio.var(unbiased=False) + 1e-7).sqrt()
    # Use the same 20-second windows and 2-second margins as NeMo.
    frames = []
    with torch.inference_mode():
        for start in range(0, len(audio), 320000):
            left, end = max(0, start - 32000), min(len(audio), start + 320000)
            scores = model(audio[None, left : end + 32000]).logits[0]
            first = (start - left) // 320
            frames.append(scores[first : first + (end - start) // 320])
        return torch.cat(frames).float().log_softmax(-1).cpu().numpy()


def detect(path, times):
    from align import listen
    from recognition import vocal_features

    phones = phonemes(path)
    _, scores, frame = listen(path)
    return compare(
        times, vocal_features(path, frame), scores.cpu().numpy(), frame, phones
    )
