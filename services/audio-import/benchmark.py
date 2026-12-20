"""Run from the private benchmark CLI. No deployed endpoint or storage."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import modal

from image import image

app = modal.App("sheetlibrary-audio-benchmark")
gpu = (
    image.pip_install("mutagen==1.47.0")
    .add_local_python_source("image")
    .add_local_dir(".", remote_path="/audio", ignore=["__pycache__", "test_*", "*.json"])
)


@app.function(image=gpu, gpu="L4", cpu=4, memory=16384, timeout=1200, retries=0)
def evaluate(audio, text):
    sys.path.insert(0, "/audio")
    from measure import measure
    from recording import lyrics, words

    result = measure(audio, text)
    if "answer" in result:
        with TemporaryDirectory() as scratch:
            path = Path(scratch, "syllables.json")
            lines = lyrics(text)
            path.write_text(json.dumps([lines, words(lines)]))
            subprocess.run(
                ["/music/bin/python", "/audio/measure.py", str(path)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            result["syllables"] = json.loads(path.read_text())
    return result


@app.local_entrypoint()
def main(recording: str, work: str):
    directory = Path(work)
    result = evaluate.remote(Path(recording).read_bytes(), (directory / "lyrics.txt").read_text())
    (directory / "result.json").write_text(json.dumps(result))
