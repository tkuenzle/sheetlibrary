"""Modal image and smoke test. Run `modal run image.py` from this directory."""

import modal

CONFORMER = "9164ac4d203bcc52bcc492f2fce397d5f7283ecf"
CHORDMINI = "aa6e3a8d7b017f082fd2aaff9329d5c26af49c03"
STEMS_SHA = "3adb4a50ad4eb18c7c4d65fcf4cf2367a07d48408a5eb7d03cd20067429dfaa8"
BEAT_SHA = "8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331"

# Spleeter needs TensorFlow and an older NumPy. Keep it out of both PyTorch
# processes. ChordMini pins a different librosa from NeMo's ASR dependencies.
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libsndfile1", "build-essential")
    .pip_install(
        "torch==2.7.1",
        "torchaudio==2.7.1",
        "nemo_toolkit[asr]==2.5.0",
        "transformers==4.53.3",
        "numpy<2",
        "lhotse==1.31.1",
    )
    .pip_install("pyarrow==20.0.0")
    .apt_install("curl", "git")
    .run_commands(
        "python -m venv /split",
        "/split/bin/pip install --no-cache-dir spleeter==2.4.2 numpy==1.24.3 soundfile==0.13.1",
        "mkdir -p /root/pretrained_models/4stems",
        "curl -fsSL --retry 3 https://github.com/deezer/spleeter/releases/download/v1.4.0/4stems.tar.gz -o /tmp/stems",
        f"echo '{STEMS_SHA}  /tmp/stems' | sha256sum -c -",
        "tar xzf /tmp/stems -C /root/pretrained_models/4stems",
        "rm /tmp/stems",
    )
    .run_commands(
        "python -m venv --system-site-packages /music",
        "/music/bin/pip install --no-cache-dir beat-this==1.1.0 librosa==0.10.1 "
        "numpy==1.26.4 scipy==1.13.1 soundfile==0.13.1 PyYAML==6.0.2 mir_eval==0.8.2 "
        "tqdm==4.67.1 matplotlib==3.10.1 seaborn==0.13.2 scikit-learn==1.6.1 pyphen==0.17.2",
        "curl -fsSL --retry 3 https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt -o /final0.ckpt",
        f"echo '{BEAT_SHA}  /final0.ckpt' | sha256sum -c -",
        "git clone https://github.com/ptnghia-j/ChordMini /cm",
        f"git -C /cm checkout {CHORDMINI}",
    )
    .run_commands(
        "curl -fsSL --retry 3 https://huggingface.co/nvidia/stt_de_conformer_ctc_large/"
        f"resolve/{CONFORMER}/stt_de_conformer_ctc_large.nemo -o /german.nemo",
    )
)

app = modal.App("audio-import-check")


@app.function(image=image, gpu="L4", cpu=4, memory=16384, timeout=600)
def check_models():
    import subprocess

    subprocess.run(
        [
            "/split/bin/python",
            "-c",
            """
import numpy as np
from spleeter.separator import Separator
assert 'vocals' in Separator('spleeter:4stems', multiprocess=False).separate(np.zeros((44100, 2), dtype='float32'))
""",
        ],
        cwd="/root",
        check=True,
        env={"CUDA_VISIBLE_DEVICES": "-1", "PATH": "/usr/local/bin:/usr/bin:/bin"},
    )
    subprocess.run(
        [
            "python",
            "-c",
            """
from nemo.collections.asr.models import ASRModel
from nemo.collections.asr.parts.utils import aligner_utils
ASRModel.restore_from('/german.nemo').cuda().eval()
""",
        ],
        check=True,
    )
    subprocess.run(
        [
            "/music/bin/python",
            "-c",
            """
from beat_this.inference import File2Beats
from src.models import load_model
from src.utils import HParams
from src.evaluation.utils.common import extract_song_features
File2Beats(checkpoint_path='/final0.ckpt', device='cuda', dbn=False)
load_model('/cm/checkpoints/btc_model_best.pth', 'BTC', HParams.load('/cm/config/ChordMini.yaml'), 'cuda')
""",
        ],
        cwd="/cm",
        check=True,
    )
    return "Loaded Spleeter, German Conformer, beat-this and ChordMini"
