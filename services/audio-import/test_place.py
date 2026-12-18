import json
import unittest
from pathlib import Path

import numpy as np

from decode import Beat, FLATS, SHARPS, SILENCE
from place import guess, place
from recording import lyrics


def word(start, end, line=0, pos=0):
    return dict(
        text="Amazing",
        t0=start,
        t1=end,
        line=line,
        start=pos,
        chars={"0": start, "1": start + 1, "4": start + 1.5},
    )


def beat(t, chord, scores=None):
    row = np.zeros(37)
    for i, p in (scores or {chord: 1}).items():
        row[i] = p
    return Beat(t, t + 1, chord, row)


class PlacementTest(unittest.TestCase):
    def test_shared_answer(self):
        fixture = json.loads(Path(__file__).with_name("answer.json").read_text())
        result = place(
            lyrics("[Verse 1]\nAmazing (me) [C] {yes}"),
            [word(0, 2)],
            [
                beat(0, 30, {30: 0.4, 22: 0.45, 9: 0.08}),
                beat(1, 15, {15: 0.5, 30: 0.3, 17: 0.1}),
            ],
            [],
            fixture["key"],
            FLATS,
        )
        self.assertEqual(result, fixture)

    def test_full_average(self):
        result = guess(
            [
                beat(0, 21, {21: 0.5, 13: 0.4, 0: 0.03, 2: 0.04}),
                beat(1, 21, {21: 0.3, 13: 0.5, 0: 0.13, SILENCE: 0.07}),
            ],
            SHARPS,
        )
        self.assertEqual(result, [["G", 0.4], ["Em", 0.45], ["C", 0.08]])

    def test_repeated_intro(self):
        intro = [beat(i, c, {c: 0.1 * i}) for i, c in enumerate([21, 6, 13, 0] * 2)]
        result = place(
            lyrics("[Verse]\nAmazing"),
            [word(8, 10)],
            [*intro, beat(8, 21)],
            range(9),
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"],
            "{start_of_verse}\n[G] [D] [Em] [C] [G] [D] [Em] [C]\n"
            "{start_of_verse: Verse}\n[G]Amazing",
        )
        self.assertEqual(result["guesses"][0][0], ["G", 0])
        self.assertEqual(result["guesses"][4][0], ["G", 0.4])

    def test_gaps(self):
        for gap in (2, 5):
            result = place(
                lyrics("[Verse]\nAmazing\nAmazing"),
                [word(0, 2), word(2 + gap, 4 + gap, 1)],
                [beat(0, 21), beat(3, 6), beat(4, 0)],
                [],
                {},
                SHARPS,
            )
            if gap == 2:
                self.assertIn("\n[D][C]Amazing", result["text"])
            else:
                self.assertIn(
                    "{start_of_verse}\n[D]\n{start_of_verse}\nAmazing", result["text"]
                )
