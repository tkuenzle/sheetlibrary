import json
import unittest

from measure import measure
from test_recording import FRAME


class MeasureTest(unittest.TestCase):
    def test_capture(self):
        paths = []
        guesses = [[["C", 0.67], ["G", 0.1], ["Am", 0.01]]]
        answer = dict(text="[C]Sing it", guesses=guesses)

        def run(step, directory):
            paths.append(directory)
            if step == "lyrics":
                words = [dict(line=0, t0=2, t1=3), dict(line=0, t0=4, t1=5)]
                (directory / "words.json").write_text(json.dumps(words))
            if step == "placing":
                (directory / "answer.json").write_text(json.dumps(answer))

        result = measure(FRAME * 100, "Sing it", run, iter([3, 12]).__next__)
        self.assertEqual(result, dict(answer=answer, cues={0: [2, 5]}, seconds=9))
        self.assertFalse(paths[0].exists())

    def test_failed(self):
        result = measure(b"bad", "Sing it", clock=iter([1, 3]).__next__)
        self.assertEqual(result, dict(error="failed", seconds=2))
