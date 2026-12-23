import json
import unittest
from pathlib import Path

import numpy as np

from decode import Beat, FLATS, SHARPS, SILENCE
from place import guess, passages, place
from recording import lyrics


def word(start, end, line=0, pos=0):
    return dict(
        text="Amazing",
        t0=start,
        t1=end,
        line=line,
        start=pos,
        chars={"0": start, "1": start + 1, "4": start + 1.5},
        ends={"0": start + 1, "1": start + 1.5, "4": end},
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
                {},
                SHARPS,
            )
            if gap == 2:
                self.assertIn("\n[D][C]Amazing", result["text"])
            else:
                self.assertIn(
                    "{start_of_verse}\n[D] [C]\n{start_of_verse}\nAmazing", result["text"]
                )

    def test_word_timed_across_break(self):
        first = word(0, 22)
        first["chars"]["4"] = 21.5
        result = place(
            lyrics("[Verse]\nAmazing\nAmazing"),
            [first, word(22, 24, 1)],
            [beat(0, 21), beat(2, 6), beat(12, 0), beat(22, 15)],
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"],
            "{start_of_verse: Verse}\n[G]Amazing\n"
            "{start_of_verse}\n[D] [C]\n{start_of_verse}\n[F]Amazing",
        )

    def test_break_before_most_of_next_line(self):
        second = word(2, 12, 1)
        second["chars"].update({"1": 11, "4": 11.5})
        second["ends"]["1"] = 11.5
        result = place(
            lyrics("[Verse]\nAmazing\nAmazing"),
            [word(0, 2), second],
            [beat(1, 21), beat(4, 6), beat(11, 0)],
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"],
            "{start_of_verse: Verse}\nA[G]mazing\n"
            "{start_of_verse}\n[D]\n{start_of_verse}\nA[C]mazing",
        )

    def test_four_seconds_is_not_a_break(self):
        self.assertEqual(passages([word(4, 6), word(10, 12, 1)], 2, 16), {})

    def test_two_changes_in_one_bar_then_a_held_chord(self):
        intro = [0, 0, 15, 15] + [21] * 8
        result = place(
            lyrics("Amazing"),
            [word(12, 14)],
            [beat(i, c) for i, c in enumerate(intro)] + [beat(12, 6)],
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"],
            "{start_of_verse}\n[C] [F] [G]\n{start_of_verse}\n[D]Amazing",
        )
        self.assertEqual(len(result["guesses"]), 4)

    def test_outro_averages_only_the_beats_in_the_passage(self):
        result = place(
            lyrics("Amazing"),
            [word(0, 2)],
            [
                beat(0, 0),
                beat(1, 0),
                beat(2, 0, {0: 0.3}),
                beat(3, 0, {0: 0.5}),
                beat(4, SILENCE),
                beat(5, 21),
                beat(6, 21),
            ],
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"], "{start_of_verse}\n[C]Amazing\n{start_of_verse}\n[C] [G]"
        )
        self.assertEqual(result["guesses"][1][0], ["C", 0.4])

    def test_sung_beat_starts_just_before_first_letter(self):
        second = word(8, 10, 1)
        second["chars"]["0"] = 8.1
        result = place(
            lyrics("Amazing\nAmazing"),
            [word(0, 2), second],
            [beat(0, 0), beat(3, 6), beat(8, 21)],
            {},
            SHARPS,
        )
        self.assertIn("\n[D]\n{start_of_verse}\n[G]Amazing", result["text"])

    def test_one_held_chord_across_two_gaps_at_the_same_line_break(self):
        first = word(0, 8)
        first["chars"]["4"] = 7.5
        second = word(8, 16, 1)
        second["chars"].update({"1": 15, "4": 15.5})
        second["ends"]["1"] = 15.5
        result = place(
            lyrics("Amazing\nAmazing"),
            [first, second],
            [beat(0, 0), beat(2, 6), beat(10, 6), beat(15, 21)],
            {},
            SHARPS,
        )
        self.assertEqual(
            result["text"],
            "{start_of_verse}\n[C]Amazing\n"
            "{start_of_verse}\n[D]\n{start_of_verse}\nA[G]mazing",
        )
