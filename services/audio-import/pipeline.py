"""One job owns all the model processes and their temporary files."""

import json
import os
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

STEPS = {
    "vocals": ["/split/bin/python", "/audio/split.py"],
    "lyrics": ["python", "/audio/align.py"],
    "beat": ["/music/bin/python", "/audio/music.py", "beats"],
    "chords": ["/music/bin/python", "/audio/music.py", "chords"],
    "placing": ["/music/bin/python", "/audio/place.py"],
}


def run_step(step, directory):
    env = os.environ.copy()
    if step == "vocals":
        env["CUDA_VISIBLE_DEVICES"] = "-1"
    # Libraries sometimes echo their inputs in warnings and tracebacks.
    subprocess.run(
        [*STEPS[step], directory],
        cwd="/root",
        env=env,
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def process(audio, lines, words, report, run=run_step):
    with TemporaryDirectory() as scratch:
        directory = Path(scratch)
        (directory / "song.mp3").write_bytes(audio)
        (directory / "lines.json").write_text(json.dumps(lines))
        (directory / "words.json").write_text(json.dumps(words))
        for step in STEPS:
            report(step)
            run(step, directory)
        return json.loads((directory / "answer.json").read_text())
