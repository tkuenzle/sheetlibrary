import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from differences import compare, distance, sounds
from variation_score import METHODS, evaluate, false_for_all, pairs, report


class DifferencesTest(unittest.TestCase):
    def test_ctc_collapse_preserves_repetitions_separated_by_blank(self):
        scores = np.eye(3)[[2, 1, 1, 2, 1, 0]] * 20 - 20
        result = sounds(scores, 2)
        self.assertEqual(list(result.argmax(axis=1)), [1, 1, 0])
        np.testing.assert_allclose((result**2).sum(axis=1), 1)
        self.assertEqual(distance(result, sounds(scores[:1], 2), 2), (None, None))

    def test_change_at_either_end_costs_one_edit(self):
        frames = np.eye(4)
        for edited in [
            frames[1:],
            frames[:-1],
            frames[[2, 1, 2, 3]],
            frames[[0, 1, 2, 0]],
        ]:
            self.assertEqual(distance(frames, edited, 2), (0.25, 0.5))
            self.assertEqual(distance(edited, frames, 2), (0.25, 0.5))
        self.assertEqual(distance(frames, frames, 2), (0, 0))

    def test_only_times_and_audio_features_reach_comparison(self):
        features = np.eye(3)[[0, 1, 0, 1, 2, 1]]
        nemo = np.pad(features, ((0, 0), (0, 1))) * 20 - 20
        phones = np.pad(features, ((0, 0), (1, 0))) * 20 - 20
        source = [0, 0.04]
        same, changed = compare(
            [[source, [0.04, 0.08]], [source, [0.08, 0.12]]],
            features,
            nemo,
            0.02,
            phones,
        )
        for method in ("vocals", "nemo", "xlsr"):
            self.assertAlmostEqual(same[method], 0)
            self.assertGreater(changed[method], 0.4)

    def test_pair_with_supplied_example_only_and_keep_correction_local(self):
        lines = [{"text": x} for x in ("Start", "Ending", "Start", "Endings", "Ending")]
        ref = {
            "id": "abc",
            "omit": [3, 4, 5],
            "sheet": {"sections": [{"lines": [{"text": ""}, *lines]}]},
        }
        current = {"lines": lines, "cues": {str(i): [i, i + 1] for i in range(5)}}
        data = {"ref": ref, "result": {"attempts": {"complete": {"current": current}}}}
        cases = pairs(data, "abc:3")
        self.assertEqual([c["source"] for c in cases], [1, 2, 2])
        self.assertEqual([c["changed"] for c in cases], [True, True, False])
        self.assertEqual(cases[0]["times"], [[0, 1], [2, 3]])
        self.assertNotIn("Ending", json.dumps(cases))

    def test_held_out_controls_cannot_influence_their_own_cutoff(self):
        rows = [
            {"song": "a", "changed": False, "test": 0.9},
            {"song": "a", "changed": True, "test": 0.8},
            {"song": "b", "changed": False, "test": 0.7},
            {"song": "b", "changed": True, "test": None},
        ]
        counts = evaluate(rows, "test", 1)
        self.assertEqual(counts["songs"]["a"], {"caught": 1, "false": 1, "noScore": 0})
        self.assertEqual(counts["noScore"], 1)
        self.assertIsNone(false_for_all(rows, "test"))
        self.assertEqual(false_for_all(rows[:-1], "test"), 1)

    def test_report_keeps_private_fields_out(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            (folder / "differences-local").mkdir()
            for song in ("abc", "def"):
                name = song + ".json"
                (folder / name).write_text(
                    json.dumps({"ref": {"id": song, "omit": [1], "title": "Private"}})
                )
                saved = {
                    "seconds": 1,
                    "pairs": [{"changed": False, "times": "Secret"}],
                    "scores": [dict.fromkeys(METHODS, 0.2)],
                }
                (folder / "differences-local" / name).write_text(json.dumps(saved))
            result = report(folder)
            self.assertEqual(result["pairs"], 2)
            self.assertNotRegex(json.dumps(result), "Secret|Private|times")
