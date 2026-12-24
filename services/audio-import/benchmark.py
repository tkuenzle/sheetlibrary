"""Run from the private benchmark CLI. No deployed endpoint or storage."""

import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic

import modal
from image import image

app = modal.App("sheetlibrary-audio-benchmark")
gpu = (
    image.pip_install("mutagen==1.47.0")
    .add_local_python_source("image")
    .add_local_dir(
        ".", remote_path="/audio", ignore=["__pycache__", "test_*", "*.json"]
    )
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


@app.function(image=gpu, gpu="L4", cpu=4, memory=16384, timeout=1200, retries=0)
def experiment(audio, inputs):
    sys.path.insert(0, "/audio")
    from pipeline import run_step
    from repeat_job import prepare

    start = monotonic()
    with TemporaryDirectory() as scratch:
        directory = Path(scratch)
        shared = prepare(directory, audio, inputs)
        subprocess.run(
            ["python", "/audio/repeat_job.py", scratch],
            cwd="/root",
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        result = json.loads((directory / "attempts.json").read_text())
        if "error" in result:
            return result
        before = monotonic()
        for step in ("beat", "chords"):
            run_step(step, directory)
        shared += monotonic() - before
        for variant, methods in result["attempts"].items():
            for name, reading in methods.items():
                before = monotonic()
                for field in ("lines", "words"):
                    (directory / f"{field}.json").write_text(json.dumps(reading[field]))
                if variant == "complete" and name == "current":
                    path = directory / "syllables.json"
                    path.write_text(json.dumps([reading["lines"], reading["words"]]))
                    subprocess.run(
                        ["/music/bin/python", "/audio/measure.py", str(path)],
                        check=True,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                    result["syllables"] = json.loads(path.read_text())
                run_step("placing", directory)
                reading["answer"] = json.loads((directory / "answer.json").read_text())
                reading["seconds"] += monotonic() - before
                reading["cues"] = {}
                for word in reading.pop("words"):
                    cue = reading["cues"].setdefault(
                        word["line"], [word["t0"], word["t1"]]
                    )
                    cue[1] = word["t1"]
        result["shared"] = shared + result.pop("listen")
        result["seconds"] = monotonic() - start
        return result


@app.local_entrypoint()
def main(recording: str, work: str, repeats: bool = False):
    directory = Path(work)
    audio = Path(recording).read_bytes()
    text = (directory / "lyrics.txt").read_text()
    result = (
        experiment.remote(audio, json.loads(text))
        if repeats
        else evaluate.remote(audio, text)
    )
    (directory / "result.json").write_text(json.dumps(result))
