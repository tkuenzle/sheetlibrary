import unittest
from types import SimpleNamespace
from unittest.mock import Mock

import numpy as np
from recognition import free, guided, transcribe, vocal_matches
from repeat_job import compare


class RepeatJobTest(unittest.TestCase):
    def test_transcript_precedes_both_inputs(self):
        scores = np.eye(6)[[0, 0, 1, 5, 2, 0, 1, 3]] * 10 - 10
        transcript = transcribe(scores, ["▁Si", "ng", "▁out", "▁now", "▁stop"])
        self.assertEqual([w for _, w, _ in transcript], ["sing", "out", "sing", "now"])
        evidence = SimpleNamespace(transcript=transcript)
        listen = Mock(return_value=(evidence, lambda tokens: None))
        inputs = {"complete": "Sing out\nSing now", "missing": "Sing out"}
        result = compare("vocals.wav", inputs, listen, {"free": free})
        listen.assert_called_once()
        self.assertEqual(result["transcript"], transcript)
        self.assertEqual(result["attempts"]["complete"]["free"]["added"], [])
        short = result["attempts"]["missing"]["free"]
        self.assertEqual(short["added"], [1])
        self.assertEqual(short["lines"][1]["text"], "sing now")

    def test_vocals_bring_back_chorus_after_a_verse(self):
        chorus, verse = np.split(np.eye(40), 2)
        evidence = SimpleNamespace(
            features=np.vstack([chorus, verse, chorus]), frame=0.05
        )
        lines = [{"text": "Chorus"}, {"text": "Verse"}]
        baseline = [{"line": i, "t0": i, "t1": i + 1} for i in range(2)]
        self.assertEqual(
            vocal_matches(evidence, lines, baseline), (lines + [lines[0]], [2])
        )

    def test_guided_second_pass_changes_one_word(self):
        scores = np.full((60, 5), -20.0)
        scores[:, -1] = 0
        transcript = []
        for start, tokens in [(2, [0, 1, 2]), (30, [0, 3, 2])]:
            for i, token in enumerate(tokens):
                t = start + 5 * i
                scores[t, -1] = -20
                scores[t, token] = 0
                if token == 3:
                    scores[t, 1] = -4
                transcript.append((t, ["we", "sing", "now", "dance"][token], 0.95))
        evidence = SimpleNamespace(
            scores=scores, encode=lambda _: [0, 1, 2], frame=0.04, transcript=transcript
        )
        lines = [{"text": "We sing now"}]
        expanded, added = guided(evidence, lines, [])
        self.assertEqual(added, [1])
        self.assertEqual(expanded, [*lines, {"text": "We dance now"}])
        self.assertEqual(lines[0]["text"], "We sing now")

    def test_inputs_use_the_same_audio_but_expand_independently(self):
        audio = SimpleNamespace(transcript=())
        listen = Mock(return_value=(audio, lambda tokens: None))

        def recognize(evidence, lines, baseline):
            self.assertIs(evidence, audio)
            self.assertEqual(len(lines), len(baseline))
            return lines + [lines[0]], [len(lines)]

        def run(inputs):
            return compare("vocals.wav", inputs, listen, {"trial": recognize})[
                "attempts"
            ]

        short = {"missing": "Hello"}
        both = run({"complete": "Hello\nElsewhere", **short})
        listen.assert_called_once_with("vocals.wav")
        alone = run(short)
        for job in (alone, both):
            trial = job["missing"]["trial"]
            self.assertEqual([w["text"] for w in trial["words"]], ["Hello"] * 2)
            self.assertEqual(trial["added"], [1])
            self.assertEqual(len(job["missing"]["current"]["lines"]), 1)
