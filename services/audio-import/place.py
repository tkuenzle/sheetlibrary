"""Turn beat choices and timed letters into an answer in sheet reading order."""

import json
import sys
from bisect import bisect_right
from collections import defaultdict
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


def chord(index, notes):
    return None if index == SILENCE else notes[index // 3] + SUFFIX[index % 3]


def guess(beats, notes):
    chosen = beats[0].chosen
    scores = np.mean([beat.scores for beat in beats], axis=0)
    others = sorted(
        (i for i in range(SILENCE) if i != chosen),
        key=lambda i: scores[i],
        reverse=True,
    )
    return [[chord(i, notes), float(scores[i])] for i in [chosen, *others[:2]]]


def beat_choices(beats, notes):
    """Keep the decoder's choices before placement, including silent beats."""
    return [[beat.start, beat.end, chord(beat.chosen, notes)] for beat in beats]


def passages(words, line_count, end):
    """A word can straddle a break even when its letters are timed correctly."""
    breaks = defaultdict(list)
    last = 0
    for line, group in groupby(words, lambda w: w["line"]):
        letters = [
            (start, word["ends"][offset])
            for word in group
            for offset, start in word["chars"].items()
        ]
        for i, (start, stop) in enumerate(letters):
            if start - last > 4:
                # Keep the line intact on the side with more sung letters.
                where = line + 1 if i > len(letters) - i else line
                breaks[where].append((last, start))
            last = stop
    if end - last > 4:
        breaks[line_count].append((last, end))
    return breaks


def place(lines, words, beats, key, notes):
    breaks = passages(words, len(lines), beats[-1].end)
    instrumentals = defaultdict(list)
    sung = list(syllables(words))
    times = [s[0] for s in sung]
    changes = defaultdict(list)
    beat_length = beats[-1].end / len(beats)
    for chosen, group in groupby(beats, lambda b: b.chosen):
        if chosen == SILENCE:
            continue
        span = list(group)
        t = span[0].start
        middle = (t + span[0].end) / 2
        in_break = False
        for line, gaps in breaks.items():
            # Several letter gaps can belong to the same passage. A chord
            # held across them still has one guess, based on its beats there.
            heard = [
                beat
                for beat in span
                if any(a <= (beat.start + beat.end) / 2 < b for a, b in gaps)
            ]
            if heard:
                instrumentals[line].append(heard)
            # A change just before the first letter can be on the sung beat.
            if any(a <= t and middle < b for a, b in gaps):
                in_break = True
        if in_break:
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

    def instrumental(line):
        chords = [emit(span) for span in instrumentals[line]]
        if chords:
            section()
            for i in range(0, len(chords), 8):
                output.append(" ".join(chords[i : i + 8]))
        return bool(chords)

    for i, line in enumerate(lines):
        text = line["text"].translate(protect)
        if instrumental(i) or "label" in line:
            section(line.get("label"))
        part, prev = "", 0
        for pos, span in changes[i]:
            part += text[prev:pos] + emit(span)
            prev = pos
        output.append(part + text[prev:])
    instrumental(len(lines))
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
    answer = place(lines, words, beats, key, notes)
    (directory / "answer.json").write_text(json.dumps(answer))
    (directory / "choices.json").write_text(json.dumps(beat_choices(beats, notes)))
