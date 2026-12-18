"""Run in the isolated Spleeter environment, on CPU as in the comparison."""

import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from spleeter.separator import Separator


def split(directory: Path):
    samples = subprocess.check_output(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-f",
            "mp3",
            "-i",
            directory / "song.mp3",
            "-t",
            "601",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-f",
            "f32le",
            "-",
        ]
    )
    audio = np.frombuffer(samples, dtype="<f4").reshape(-1, 2)
    if len(audio) > 600 * 44100:
        raise ValueError("duration")
    separator = Separator("spleeter:4stems", multiprocess=False)
    tracks = separator.separate(audio)
    band = tracks["bass"] + tracks["other"]
    sf.write(directory / "vocals.wav", tracks["vocals"], 44100)
    sf.write(directory / "bass.wav", tracks["bass"], 44100)
    sf.write(directory / "band.wav", band, 44100)
    sf.write(directory / "instrumental.wav", band + tracks["drums"], 44100)


if __name__ == "__main__":
    split(Path(sys.argv[1]))
