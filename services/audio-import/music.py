"""Beat and chord evidence. Run under /music/bin/python."""

import json
import sys
from pathlib import Path

import numpy as np


def beats(directory):
    from beat_this.inference import File2Beats

    detect = File2Beats(checkpoint_path="/final0.ckpt", device="cuda", dbn=False)
    times, downbeats = detect(str(directory / "song.mp3"))
    (directory / "beats.json").write_text(
        json.dumps(
            {
                "beats": [round(float(t), 3) for t in times],
                "downbeats": [round(float(t), 3) for t in downbeats],
            }
        )
    )


def tune(directory):
    import librosa
    import soundfile as sf

    rate = 22050
    for track in ("song.mp3", "band.wav", "instrumental.wav"):
        audio, _ = librosa.load(directory / track, sr=rate, mono=True)
        if track == "song.mp3":
            tuning = librosa.estimate_tuning(
                y=librosa.effects.harmonic(audio),
                sr=rate,
                bins_per_octave=36,
            )
        corrected = librosa.effects.pitch_shift(audio, sr=rate, n_steps=-tuning)
        sf.write(directory / (track + ".tuned.wav"), corrected, rate)

    # The three octaves C1 to B3, using ChordMini's frame spacing.
    bass, _ = librosa.load(directory / "bass.wav", sr=rate, mono=True)
    notes = np.abs(
        librosa.cqt(
            bass, sr=rate, hop_length=2048, fmin=librosa.note_to_hz("C1"), n_bins=36
        )
    )
    chroma = notes.reshape(3, 12, -1).sum(0).T
    energy = chroma.sum(1, keepdims=True)
    return np.hstack([chroma / (energy + 1e-9), energy]).astype(np.float32)


def probabilities(model, features, mean, std):
    import torch

    # The checkpoint was trained on 108 frames. Overlap by half a window.
    n, window = len(features), 108
    x = (features - np.asarray(mean)) / (np.asarray(std) + 1e-8)
    x = np.pad(x, ((0, window), (0, 0)))
    scores = np.zeros((n, 170))
    count = np.zeros(n)
    with torch.no_grad():
        for start in range(0, n, window // 2):
            batch = torch.tensor(
                x[start : start + window], dtype=torch.float32, device="cuda"
            )
            result = torch.softmax(model(batch[None]), dim=-1)[0].cpu().numpy()
            size = min(window, n - start)
            scores[start : start + size] += result[:size]
            count[start : start + size] += 1
    return (scores / count[:, None]).astype(np.float32)


def chords(directory):
    sys.path.insert(0, "/cm")
    from src.models import load_model
    from src.utils import HParams, idx2voca_chord
    from src.evaluation.utils.common import extract_song_features

    bass = tune(directory)
    config = HParams.load("/cm/config/ChordMini.yaml")
    model, mean, std = load_model(
        "/cm/checkpoints/btc_model_best.pth", "BTC", config, "cuda"
    )
    model.eval()
    tracks = []
    for name in (
        "song.mp3",
        "song.mp3.tuned.wav",
        "instrumental.wav.tuned.wav",
        "band.wav.tuned.wav",
    ):
        features, frame = extract_song_features(str(directory / name), config)
        tracks.append(probabilities(model, features, mean, std))
    labels = idx2voca_chord()
    np.savez(
        directory / "evidence.npz",
        bass=bass,
        frame=frame,
        labels=[labels[i] for i in range(170)],
        reference=tracks[0],
        mix=tracks[1],
        instrumental=tracks[2],
        band=tracks[3],
    )


if __name__ == "__main__":
    {"beats": beats, "chords": chords}[sys.argv[1]](Path(sys.argv[2]))
