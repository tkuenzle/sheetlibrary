import unittest
from types import SimpleNamespace
from unittest.mock import Mock

import numpy as np
from passages import grouped, restore, warped


class PassageTest(unittest.TestCase):
    def setUp(self):
        self.lines = [{"text": c} for c in "ABCD"]
        self.frames = np.eye(80, dtype=np.float32)
        self.words = [{"line": i, "t0": i, "t1": i + 1} for i in range(4)]

    def match(self, method, track, words=None):
        evidence = SimpleNamespace(frame=0.05, features=track)
        return method(evidence, self.lines, words or self.words)

    def test_partial_repeat_before_last_line(self):
        track = np.vstack([self.frames[:60], self.frames[:40], self.frames[60:]])
        self.words[3].update(t0=5, t1=6)
        for method in (grouped, warped):
            output, added = self.match(method, track)
            self.assertEqual(added, [3, 4])
            self.assertEqual(output, self.lines[:3] + self.lines[:2] + self.lines[3:])

    def test_local_tempo_changes(self):
        # Stretch the first line, then compress the second.
        indices = [i for i in range(20) for _ in range(1 + int(i % 3 == 0))]
        indices.extend(i for i in range(20, 40) if i % 4)
        track = np.vstack([self.frames, self.frames[indices]])
        self.assertEqual(self.match(grouped, track)[1], [])
        self.assertEqual(
            self.match(warped, track), (self.lines + self.lines[:2], [4, 5])
        )

    def test_complete_text_and_silence(self):
        track = np.vstack([self.frames[:40], self.frames[:40], np.zeros((80, 80))])
        self.lines = self.lines[:2] * 2
        for method in (grouped, warped):
            self.assertEqual(self.match(method, track), (self.lines, []))

    def test_single_line_and_reversed_pair_are_insufficient(self):
        for tail in (
            self.frames[:20],
            np.vstack([self.frames[20:40], self.frames[:20]]),
        ):
            self.assertEqual(self.match(warped, np.vstack([self.frames, tail]))[1], [])

    def test_matches_cannot_bridge_supplied_sections(self):
        # A blank line starts a section even without a named heading.
        self.lines[2]["label"] = None
        track = np.vstack([self.frames, self.frames[20:60]])
        for method in (grouped, warped):
            self.assertEqual(self.match(method, track), (self.lines, []))

    def test_repeat_can_precede_its_example(self):
        track = np.vstack([self.frames[40:], self.frames])
        for word in self.words:
            word["t0"] += 2
            word["t1"] += 2
        for method in (grouped, warped):
            self.assertEqual(
                self.match(method, track), (self.lines[2:] + self.lines, [0, 1])
            )

    def test_stretched_ending_and_adjacent_passes(self):
        track = np.vstack([self.frames] * 3)
        self.words[2].update(t1=8)
        self.words[3].update(t0=8, t1=12)
        for method in (grouped, warped):
            self.assertEqual(
                self.match(method, track), (self.lines * 3, list(range(4, 12)))
            )

    def restored(self, track):
        hear = Mock(return_value=SimpleNamespace(frame=0.05, features=track))
        align = Mock()
        return *restore(self.lines, self.words, hear, align), hear, align

    def test_a_chorus_written_once_comes_back(self):
        self.lines[0]["label"] = "Verse"
        self.lines[2]["label"] = "Chorus"
        track = np.vstack([self.frames, self.frames[40:]])
        lines, words, added, _, align = self.restored(track)
        self.assertEqual(lines, self.lines + self.lines[2:])
        self.assertEqual(added, [4, 5])
        self.assertEqual([w["text"] for w in words], list("ABCDCD"))
        align.assert_called_once_with(words)

    def test_complete_lyrics_keep_their_first_timing(self):
        self.lines[0]["label"] = self.lines[2]["label"] = None
        lines, words, added, _, align = self.restored(self.frames)
        self.assertIs(lines, self.lines)
        self.assertIs(words, self.words)
        self.assertEqual(added, [])
        align.assert_not_called()

    def test_lyrics_without_section_breaks_stay_as_they_are(self):
        self.lines[0]["label"] = None
        track = np.vstack([self.frames, self.frames])
        self.assertEqual(len(self.match(warped, track)[1]), 4)
        lines, _, added, hear, align = self.restored(track)
        self.assertEqual((lines, added), (self.lines, []))
        hear.assert_not_called()
        align.assert_not_called()
