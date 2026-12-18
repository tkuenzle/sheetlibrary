import json
import unittest
from unittest.mock import Mock

from jobs import check, start
from pipeline import process
from test_recording import FRAME


class JobsTest(unittest.TestCase):
    def test_validation_before_spawn(self):
        spawn = Mock()
        self.assertEqual(start(b"invalid", "Sing", spawn), {"error": "mp3"})
        self.assertEqual(start(FRAME * 100, "", spawn), {"error": "lyrics"})
        spawn.assert_not_called()

    def test_resuming(self):
        spawn = Mock()
        call = spawn.return_value
        call.object_id = "fc-test"
        self.assertEqual(start(FRAME * 100, "Sing", spawn), {"id": "fc-test"})
        steps = {"fc-test": "beat"}
        call.get.side_effect = [TimeoutError(), {"answer": "done"}]
        self.assertEqual(check("fc-test", call, steps, False), {"step": "beat"})
        call.get.assert_called_with(timeout=0)
        self.assertEqual(check("fc-test", call, steps, False), {"answer": "done"})
        self.assertFalse(steps)
        spawn.assert_called_once()

    def test_cancel(self):
        call = Mock(object_id="fc-test")
        steps = {"fc-test": "chords"}
        check("fc-test", call, steps, True)
        call.cancel.assert_called_once_with(terminate_containers=True)
        self.assertFalse(steps)

    def test_scratch(self):
        reports = []
        paths = []

        def run(step, directory):
            paths.append(directory)
            self.assertEqual((directory / "song.mp3").read_bytes(), b"audio")
            (directory / "answer.json").write_text(json.dumps({"text": "Sing"}))

        result = process(b"audio", [], [], reports.append, run)
        self.assertEqual(result, {"text": "Sing"})
        self.assertEqual(reports, ["vocals", "lyrics", "beat", "chords", "placing"])
        self.assertFalse(paths[0].exists())
        for error in (RuntimeError, KeyboardInterrupt):

            def abort(step, directory):
                paths.append(directory)
                raise error()

            with self.assertRaises(error):
                process(b"audio", [], [], reports.append, abort)
            self.assertFalse(paths[-1].exists())
