"""Private, paired-line benchmark. The remote detector gets only audio and times."""

import json
import re
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic

import modal
from image import image

app = modal.App("sheetlibrary-audio-benchmark")
REPO = "https://huggingface.co/facebook/wav2vec2-xlsr-53-espeak-cv-ft/resolve/2c733782da5604684829819a5eb744c193fe9398"
SHA = "04366b6c8d24099ef313cf02f0e58d26f5dddfda16edbfc8eb2c713d94a9f551"
gpu = (
    image.run_commands(
        "mkdir -p /xlsr",
        f"curl -fsSL --retry 3 {REPO}/config.json -o /xlsr/config.json",
        f"curl -fsSL --retry 3 {REPO}/pytorch_model.bin -o /xlsr/pytorch_model.bin",
        f"echo '{SHA}  /xlsr/pytorch_model.bin' | sha256sum -c -",
    )
    .add_local_python_source("image")
    .add_local_dir(
        ".", remote_path="/audio", ignore=["__pycache__", "test_*", "*.json"]
    )
)


@app.function(image=gpu, gpu="L4", cpu=4, memory=16384, timeout=900, max_containers=4)
def evaluate(audio, times):
    sys.path.insert(0, "/audio")
    from differences import detect
    from pipeline import run_step

    start = monotonic()
    with TemporaryDirectory() as scratch:
        directory = Path(scratch)
        (directory / "song.mp3").write_bytes(audio)
        run_step("vocals", directory)
        scores = detect(str(directory / "vocals.wav"), times)
    return {"seconds": monotonic() - start, "scores": scores}


@app.local_entrypoint()
def main(dataset: str, run_id: str, changed: str = ""):
    from variation_score import pairs

    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z", run_id):
        raise ValueError("Invalid run ID")
    root = Path(dataset).resolve()
    folder = root / "audio" / "repeats" / run_id
    out = folder / "differences-local"
    out.mkdir(mode=0o700, exist_ok=True)
    songs = {
        json.loads(p.read_text())["id"]: p.parent / "song.mp3"
        for p in (root / "songs").glob("*/expected.json")
    }
    jobs = {}
    for path in sorted(folder.glob("*.json")):
        data = json.loads(path.read_text())
        if not data["ref"]["omit"]:
            continue
        items = pairs(data, changed)
        target = out / path.name
        if target.exists():
            if json.loads(target.read_text())["pairs"] != items:
                raise ValueError("Saved pairs differ")
            continue
        jobs[path.stem] = items
    if not jobs:
        return
    tasks = ((songs[k].read_bytes(), [p["times"] for p in v]) for k, v in jobs.items())
    for key, result in zip(jobs, evaluate.starmap(tasks), strict=True):
        target = out / f"{key}.json"
        with target.open("x") as f:
            json.dump({"pairs": jobs[key], **result}, f)
        print("Saved", len(jobs[key]), "pairs")
