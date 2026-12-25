import json
import unittest
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory

from listening_score import (
    agreed_edges,
    compare,
    report,
    request_for,
    score_pairs,
    score_song,
    timed_matches,
)


class ListeningTest(unittest.TestCase):
    def test_two_models_must_agree_on_both_passes_to_edit_a_copy(self):
        source = ["one", "green", "hat"]
        both = (source, ["two", "blue", "hats"])
        partial = (["one", "red", "cat"], ["two", "hats"])
        empty = ([], [])
        self.assertEqual(
            agreed_edges(source, [both, partial, empty]), ["two", "green", "hat"]
        )
        self.assertEqual(
            agreed_edges(source, [both, both, empty]), ["two", "green", "hats"]
        )
        self.assertEqual(agreed_edges(source, [both, empty, empty]), source)
        self.assertEqual(source, ["one", "green", "hat"])

    def test_prompt_uses_only_short_input_and_its_estimated_starts(self):
        supplied = [{"text": "Blue"}, {"text": "Green", "label": "Chorus"}]
        full = [*supplied, {"text": "Hidden"}]
        data = {
            "ref": {
                "omit": [3],
                "sheet": {"sections": [{"lines": [{"text": ""}, *full]}]},
            },
            "result": {
                "attempts": {
                    "complete": {"current": {"lines": full}},
                    "missing": {
                        "current": {"lines": supplied},
                        "warped": {"cues": {"0": [0, 1], "1": [2.34, 4]}},
                    },
                }
            },
        }
        pair = {"source": 2, "repeat": 3, "times": [[2, 3], [4, 5]], "changed": True}
        request = request_for(data, [pair])
        self.assertEqual(request["lyrics"], "Blue\n\nGreen")
        self.assertEqual(request["starts"], [0, 2.3])
        self.assertEqual(request["pairs"], [[0, 1, "Green"]])
        self.assertNotRegex(json.dumps(request), "Hidden|changed|omit|Chorus")
        full[-1]["text"] = "Another answer"
        pair["changed"] = False
        self.assertEqual(request_for(data, [pair]), request)
        with self.assertRaises(KeyError):
            request_for(data, [{**pair, "source": 3}])

    def test_saying_same_copies_the_supplied_words_but_does_not_fix_a_change(self):
        trial = {
            "solo": ["One day", "One day"],
            "blind": ["SAME."],
            "guided": ["Two days"],
        }
        saved = {
            name: {"mix": trial, "vocals": trial}
            for name in ("voxtral", "qwen", "whisper")
        }
        saved["request"] = {"pairs": [[0, 1, "One day"]]}
        summary = defaultdict(Counter)
        pair = {"changed": True, "repeat": 2}
        score_pairs(summary, [pair], ["One day", "Two days"], saved)
        self.assertEqual(summary["blind-mix"]["copied"], 1)
        self.assertEqual(summary["blind-mix"]["correct"], 0)
        self.assertEqual(summary["guided-vocals"]["correct"], 1)
        self.assertEqual(summary["copy"]["errors"], 2)
        with self.assertRaises(ValueError):
            score_pairs(summary, [pair], ["One day", "One day"], saved)

    def test_flagging_a_change_and_getting_the_words_right_are_separate(self):
        counts = Counter()
        compare(counts, ["two", "days"], ["one", "days"], ["one"], ["two"])
        self.assertEqual(counts["firstWord"], 1)
        self.assertEqual(counts["correct"], 0)
        self.assertEqual(counts["flagged"], 1)
        compare(counts, ["day"], ["day"], ["night"], ["night"])
        self.assertEqual(counts["false"], 0)
        self.assertEqual(counts["wrong"], 1)

    def test_missing_supplied_lines_are_not_counted_as_restored_repeats(self):
        counts = Counter()
        score_song(counts, ["A", "B", "A"], ["A", "B"], "A!\na\nC")
        self.assertEqual(counts["missing"], 1)
        self.assertEqual(counts["extra"], 1)
        self.assertEqual(counts["lostSupplied"], 1)
        self.assertEqual(counts["preserved"], 0)

    def test_timed_matches_require_the_same_pass(self):
        cues = {"0": [0, 2], "1": [4, 6]}
        self.assertEqual(timed_matches(["A", "A"], cues, ["A"], {"0": [5, 6]}), 1)
        self.assertEqual(timed_matches(["A", "B"], cues, ["A"], {"0": [5, 6]}), 0)

    def test_offline_correction_only_changes_the_reference(self):
        full = [{"text": "Old"}, {"text": "Old"}]
        cues = {"0": [0, 1], "1": [2, 3]}
        current = {"lines": full[:1], "cues": {"0": [0, 1]}}
        complete = {"lines": full, "cues": cues}
        data = {
            "ref": {"sheet": {"sections": [{"lines": full}]}, "omit": [1]},
            "result": {
                "attempts": {
                    "complete": {"current": complete},
                    "missing": {"current": current, "warped": complete},
                }
            },
        }
        pairs = [
            {"source": 1, "repeat": 2, "changed": True, "times": list(cues.values())}
        ]
        trial = {
            "solo": ["Old", "New"],
            "blind": ["SAME"],
            "guided": ["New"],
            "song": "Old\nNew",
            "alignment": {"cues": cues},
        }
        saved = {
            name: {"mix": trial, "vocals": {**trial, "alignment": None}, "seconds": 1}
            for name in ("voxtral", "whisper", "qwen")
        }
        saved.update(request=request_for(data, pairs), seconds=5)
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            for name, value in (
                ("example.json", data),
                ("differences-local/example.json", {"pairs": pairs}),
                ("transcripts/example.json", saved),
                ("scoring/corrections.json", {"example": {"2": "New"}}),
            ):
                (folder / name).parent.mkdir(exist_ok=True)
                (folder / name).write_text(json.dumps(value))
            result = report(folder)
        self.assertEqual(result["songs"]["mix"]["timed"], 2)
        self.assertEqual(result["songs"]["mix"]["variantsPresent"], 1)
        self.assertEqual(result["songs"]["mix"]["variantsTimed"], 1)
        self.assertEqual(result["songs"]["vocals"]["variantsTimed"], 0)
        self.assertEqual(result["songs"]["warped"]["variantsPresent"], 0)
        self.assertEqual(result["songs"]["vocals"]["timed"], 0)
        self.assertEqual(result["songs"]["warped"]["missing"], 1)
        self.assertEqual(result["pairs"]["guided-mix"]["correct"], 1)
        self.assertNotRegex(json.dumps(result), "Old|New|example")
