"""Turn beat choices and timed letters into an answer in sheet reading order."""

import json
import sys
from bisect import bisect_right
from collections import Counter, defaultdict
from itertools import groupby, pairwise
from pathlib import Path

import numpy as np
import pyphen

from decode import SILENCE, SUFFIX, decode

hyphenator = pyphen.Pyphen(lang="de_CH", left=1, right=1)


def syllables(words):
    for word in words:
        text = word["text"]
        cuts = [0, *hyphenator.positions(text), len(text)]
        for start, end in pairwise(cuts):
            if start and not any(c in "aeiouyäöüàéè" for c in text[start:end].lower()):
                continue
            for i in range(start, end):
                if str(i) in word["chars"]:
                    yield (
                        word["chars"][str(i)],
                        word["line"],
                        word["start"] + i,
                        word["t1"],
                    )
                    break


def guess(beats, notes):
    chosen = beats[0].chosen
    scores = np.mean([beat.scores for beat in beats], axis=0)
    others = sorted(
        (i for i in range(SILENCE) if i != chosen),
        key=lambda i: scores[i],
        reverse=True,
    )
    return [
        [notes[i // 3] + SUFFIX[i % 3], float(scores[i])] for i in [chosen, *others[:2]]
    ]


def bars(beats, downbeats, start, end):
    """Use the chord heard longest in each bar, with that occurrence's scores."""
    edges = [start, *(t for t in downbeats if start < t < end), end]
    for left, right in pairwise(edges):
        coverage = Counter()
        sounding = defaultdict(list)
        for beat in beats:
            overlap = min(right, beat.end) - max(left, beat.start)
            if overlap > 0 and beat.chosen != SILENCE:
                coverage[beat.chosen] += overlap
                sounding[beat.chosen].append(beat)
        if coverage:
            yield sounding[coverage.most_common(1)[0][0]]


def place(lines, words, beats, downbeats, key, notes):
    # Keep pasted lines intact even when the aligner puts a break inside one.
    # As in the spike, insert the break before the next word's line.
    breaks = defaultdict(list)
    last = 0
    for word in words:
        if word["t0"] - last > 4:
            breaks[word["line"]].append((last, word["t0"]))
        last = word["t1"]
    if beats[-1].end - last > 4:
        breaks[len(lines)].append((last, beats[-1].end))

    sung = list(syllables(words))
    times = [s[0] for s in sung]
    changes = defaultdict(list)
    beat_length = beats[-1].end / len(beats)
    for chosen, group in groupby(beats, lambda b: b.chosen):
        span = list(group)
        t = span[0].start
        if chosen == SILENCE or any(
            a <= t < b for gaps in breaks.values() for a, b in gaps
        ):
            continue
        i = bisect_right(times, t + 0.15)
        if i and t < sung[i - 1][3] + 0.05:
            _, line, pos, _ = sung[i - 1]
        elif i < len(sung) and (
            not i or sung[i][1] == sung[i - 1][1] or times[i] - t <= beat_length * 1.5
        ):
            _, line, pos, _ = sung[i]
        else:
            line = sung[i - 1][1]
            pos = len(lines[line]["text"])
        changes[line].append((pos, span))

    # One UTF-16 unit for one unit, so unescaping never moves a chord.
    used = set("".join(line["text"] for line in lines))
    free = (chr(i) for i in range(0xE000, 0xF900) if chr(i) not in used)
    escapes = {next(free): c for c in "[]{}" if c in used}
    protect = str.maketrans({c: code for code, c in escapes.items()})
    output, guesses = [], []

    def emit(span):
        choices = guess(span, notes)
        guesses.append(choices)
        return f"[{choices[0][0]}]"

    def section(label=None):
        output.append(f"{{start_of_verse: {label}}}" if label else "{start_of_verse}")

    def instrumental(gap):
        chords = [emit(span) for span in bars(beats, downbeats, *gap)]
        if chords:
            section()
            for i in range(0, len(chords), 8):
                output.append(" ".join(chords[i : i + 8]))
        return bool(chords)

    for i, line in enumerate(lines):
        text = line["text"].translate(protect)
        inserted = False
        for gap in breaks[i]:
            inserted |= instrumental(gap)
        if inserted or "label" in line:
            section(line.get("label"))
        part, prev = "", 0
        for pos, span in changes[i]:
            part += text[prev:pos] + emit(span)
            prev = pos
        output.append(part + text[prev:])
    for gap in breaks[len(lines)]:
        instrumental(gap)
    return {
        "text": "\n".join(output),
        "escapes": escapes,
        "key": key,
        "guesses": guesses,
    }


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    lines, words, rhythm = [
        json.loads((directory / name).read_text())
        for name in ("lines.json", "words.json", "beats.json")
    ]
    with np.load(directory / "evidence.npz") as data:
        key, notes, beats = decode(data, rhythm, lines, words)
    answer = place(lines, words, beats, rhythm["downbeats"], key, notes)
    (directory / "answer.json").write_text(json.dumps(answer))
