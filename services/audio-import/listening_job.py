"""Private multimodal comparison. Only the short input and clip times leave the client."""

import json
import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic

import modal
from image import image

app = modal.App("sheetlibrary-audio-benchmark")
MODELS = {
    "voxtral": (
        "mistralai/Voxtral-Mini-3B-2507",
        "3060fe34b35ba5d44202ce9ff3c097642914f8f3",
    ),
    "qwen": ("Qwen/Qwen3-ASR-1.7B", "7278e1e70fe206f11671096ffdd38061171dd6e5"),
    "whisper": ("openai/whisper-large-v2", "ae4642769ce2ad8fc292556ccea8e901f1530655"),
}

# Isolate the recognizers' Transformers version from NeMo. Download only
# the pinned Transformers weights before any private recording is present.
gpu = (
    image.run_commands(
        "python -m venv --system-site-packages /speech",
        "/speech/bin/pip install --no-cache-dir 'mistral-common[audio]==1.8.6' "
        "transformers==4.57.6 accelerate==1.12.0 nagisa==0.2.11 soynlp==0.0.493 "
        "librosa==0.10.2.post1 soundfile==0.13.1 'numpy<2' 'setuptools<81'",
        "/speech/bin/pip install --no-cache-dir --no-deps qwen-asr==0.0.6",
        "/speech/bin/python -c 'from transformers import VoxtralForConditionalGeneration, WhisperForConditionalGeneration; from qwen_asr import Qwen3ASRModel'",
    )
    .run_commands(
        *[
            "HF_HUB_DISABLE_XET=1 HF_HUB_DOWNLOAD_TIMEOUT=180 /speech/bin/python -c "
            f"\"from huggingface_hub import snapshot_download; snapshot_download('{repo}', revision='{revision}', "
            f"local_dir='/{name}', allow_patterns=['*.json','model*.safetensors','merges.txt'],max_workers=3)\""
            for name, (repo, revision) in MODELS.items()
        ]
    )
    .pip_install("mutagen==1.47.0")
    .env(
        {
            "HF_HUB_OFFLINE": "1",
            "HF_HUB_DISABLE_TELEMETRY": "1",
            "TOKENIZERS_PARALLELISM": "false",
        }
    )
    .add_local_python_source("image")
    .add_local_dir(
        ".", remote_path="/audio", ignore=["__pycache__", "test_*", "*.json"]
    )
)


@app.function(image=gpu, timeout=600)
def check():
    subprocess.run(
        [
            "/speech/bin/python",
            "-c",
            (
                "from transformers import AutoProcessor; from qwen_asr import Qwen3ASRModel; "
                "print([type(AutoProcessor.from_pretrained('/'+k)).__name__ for k in ('voxtral','whisper','qwen')])"
            ),
        ],
        check=True,
    )


# Time the transcript as written. The import's own step would add repeats.
AS_WRITTEN = """
import json, sys
from pathlib import Path
sys.path.insert(0, "/audio")
from align import listen, time_words
folder = Path(sys.argv[1])
words = json.loads((folder / "words.json").read_text())
path = str(folder / "vocals.wav")
time_words(path, words, *listen(path))
(folder / "words.json").write_text(json.dumps(words))
"""


def align_song(directory, text):
    from pipeline import run_step
    from recording import lyrics, words

    lines = lyrics(text)
    tokens = words(lines)
    if any(not words([line]) for line in lines):
        raise ValueError("Empty sung line")
    (directory / "lines.json").write_text(json.dumps(lines))
    (directory / "words.json").write_text(json.dumps(tokens))
    subprocess.run(
        ["python", "-c", AS_WRITTEN, directory],
        cwd="/root",
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    run_step("placing", directory)
    cues = {}
    for word in json.loads((directory / "words.json").read_text()):
        cue = cues.setdefault(word["line"], [word["t0"], word["t1"]])
        cue[1] = word["t1"]
    return {"cues": cues, "answer": json.loads((directory / "answer.json").read_text())}


@app.function(
    image=gpu, gpu="L4", cpu=4, memory=16384, max_containers=4, timeout=1200, retries=0
)
def listen(audio, request, methods):
    sys.path.insert(0, "/audio")
    from pipeline import run_step

    start = monotonic()
    result = {}
    with TemporaryDirectory() as scratch:
        directory = Path(scratch)
        (directory / "song.mp3").write_bytes(audio)
        (directory / "request.json").write_text(json.dumps(request))
        run_step("vocals", directory)
        for track, source in (("mix", "song.mp3"), ("vocals", "vocals.wav")):
            subprocess.run(
                [
                    "ffmpeg",
                    "-loglevel",
                    "error",
                    "-i",
                    directory / source,
                    "-ar",
                    "16000",
                    "-ac",
                    "1",
                    "-c:a",
                    "pcm_f32le",
                    directory / f"{track}-16.wav",
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        for name in methods:
            before = monotonic()
            reply = directory / "reply.json"
            reply.unlink(missing_ok=True)
            proc = subprocess.run(
                ["/speech/bin/python", "/audio/listening.py", directory, name],
                cwd="/root",
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
            trial = (
                json.loads(reply.read_text())
                if not proc.returncode
                else {"error": "Process failed"}
            )
            trial["seconds"] = monotonic() - before
            result[name] = trial
        if "voxtral" in result and "error" not in result["voxtral"]:
            for step in ("beat", "chords"):
                run_step(step, directory)
            for track in ("mix", "vocals"):
                trial = result["voxtral"][track]
                try:
                    trial["alignment"] = align_song(directory, trial["song"])
                except (ValueError, subprocess.CalledProcessError):
                    trial["alignment"] = None
    result["seconds"] = monotonic() - start
    return result


@app.local_entrypoint()
def main(dataset: str, run_id: str, only: str = ""):
    from listening_score import request_for

    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z", run_id):
        raise ValueError("Invalid run ID")
    root = Path(dataset).resolve()
    folder = root / "audio" / "repeats" / run_id
    out = folder / "transcripts"
    out.mkdir(mode=0o700, exist_ok=True)
    songs = {
        json.loads(p.read_text())["id"]: p.parent / "song.mp3"
        for p in (root / "songs").glob("*/expected.json")
    }
    jobs = []
    for path in sorted((folder / "differences-local").glob("*.json")):
        if only and path.stem != only:
            continue
        data = json.loads((folder / path.name).read_text())
        request = request_for(data, json.loads(path.read_text())["pairs"])
        target = out / path.name
        saved = (
            json.loads(target.read_text())
            if target.exists()
            else {"request": request, "seconds": 0}
        )
        if request != saved["request"]:
            raise ValueError("Saved input differs")
        pending = [
            name for name in MODELS if name not in saved or "error" in saved[name]
        ]
        if pending:
            jobs.append((target, saved, pending))
    if not jobs:
        print("No pending recordings")
        return
    tasks = (
        (songs[p.stem].read_bytes(), s["request"], methods) for p, s, methods in jobs
    )
    failed = False
    for (target, saved, methods), result in zip(
        jobs, listen.starmap(tasks), strict=True
    ):
        result["seconds"] += saved["seconds"]
        saved.update(result)
        temporary = target.with_suffix(".tmp")
        temporary.write_text(json.dumps(saved))
        temporary.replace(target)
        for name in methods:
            trial = saved[name]
            print(
                target.stem,
                name,
                trial.get("error", "OK"),
                trial.get("trace", []),
                round(trial["seconds"], 1),
            )
            failed |= "error" in trial
    if failed:
        raise RuntimeError("One or more model trials failed")
