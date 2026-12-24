import json
import unittest

from measure import measure
from pipeline import process
from place import beat_choices
from decode import FLATS, SILENCE
from test_place import beat
from test_recording import FRAME


class MeasureTest(unittest.TestCase):
    def test_capture(self):
        paths = []
        guesses = [[["C", 0.67], ["G", 0.1], ["Am", 0.01]]]
        answer = dict(text="[C]Sing it", guesses=guesses)
        timed = [
            dict(line=0, start=0, t0=2, t1=3, chars={"0": 2}, ends={"0": 3}),
            dict(line=0, start=5, t0=4, t1=5, chars={"0": 4}, ends={"0": 5}),
        ]

        def run(step, directory):
            paths.append(directory)
            if step == "lyrics":
                words = [dict(timed[0], text="Sing"), dict(timed[1], text="it")]
                (directory / "words.json").write_text(json.dumps(words))
                (directory / "added.json").write_text("[]")
            if step == "beat":
                (directory / "beats.json").write_text('{"downbeats":[1]}')
            if step == "placing":
                choices = beat_choices([beat(0, SILENCE), beat(1, 5), beat(2, 0)], FLATS)
                (directory / "choices.json").write_text(json.dumps(choices))
                (directory / "answer.json").write_text(json.dumps(answer))

        result = measure(FRAME * 100, "Sing it", run, iter([3, 12]).__next__)
        evidence = dict(
            words=timed, downbeats=[1], beats=[[0, 1, None], [1, 2, "Db7"], [2, 3, "C"]]
        )
        self.assertEqual(
            result,
            dict(answer=answer, added=[], cues={0: [2, 5]}, evidence=evidence, seconds=9),
        )
        self.assertEqual(process(b"audio", [], [], lambda _: None, run), answer)
        self.assertFalse(paths[0].exists())

    def test_cues_follow_the_supplied_lines(self):
        def run(step, directory):
            if step == "lyrics":
                words = [dict(line=i, text="La", t0=i, t1=i + 1) for i in range(4)]
                (directory / "words.json").write_text(json.dumps(words))
                (directory / "added.json").write_text("[1, 2]")
            if step == "beat":
                (directory / "beats.json").write_text('{"downbeats":[]}')
            if step == "placing":
                (directory / "choices.json").write_text("[]")
                (directory / "answer.json").write_text("{}")

        result = measure(FRAME * 100, "La\nLa", run, iter([0, 1]).__next__)
        self.assertEqual(result["added"], [1, 2])
        self.assertEqual(result["cues"], {0: [0, 1], 1: [3, 4]})
        self.assertEqual([w["line"] for w in result["evidence"]["words"]], [0, 1, 2, 3])

    def test_failed(self):
        result = measure(b"bad", "Sing it", clock=iter([1, 3]).__next__)
        self.assertEqual(result, dict(error="failed", seconds=2))
