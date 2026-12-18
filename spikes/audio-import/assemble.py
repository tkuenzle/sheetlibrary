"""Download what models_all wrote and lay out one work directory per way of separating, so
decode.py, place.py, check-answers.ts and measure.py run on each unchanged. Throwaway.

usage: assemble.py <work dir> [download [spleeter|scnet]]

<work>/raw/<slug>/     the files from the volume
<work>/v-<name>/       a work dir: dataset and lyrics link to <work>'s; results/<slug>/ links to raw
  rof      round 3: BS-RoFormer's vocals and instrumental, Demucs's bass and track without drums
  demucs   Demucs alone: its vocals; its bass, drums and other in place of the instrumental
  mix      no separation: the mix for the words; its harmonic part and its low notes for the chords
"""
import os, subprocess, sys

S = sys.argv[1]
FILES = ["align.json", "align-demucs.json", "align-mix.json", "chords.json", "chordmini-meta.json",
         "chordmini-probs.npy", "chordmini-probs-t.npy", "chordmini-probs-inst-t.npy",
         "chordmini-probs-nodrums-t.npy", "chordmini-probs-nonvocal-t.npy", "chordmini-probs-harm-t.npy",
         "bass-chroma.npy", "bass-chroma-mix.npy"]
SHARED = ["chords.json", "chordmini-meta.json", "chordmini-probs.npy", "chordmini-probs-t.npy"]
# The names decode.py and place.py read -> the file each way of separating uses.
VARIANTS = {
    "rof": {"align.json": "align.json", "chordmini-probs-inst-t.npy": "chordmini-probs-inst-t.npy",
            "chordmini-probs-nodrums-t.npy": "chordmini-probs-nodrums-t.npy", "bass-chroma.npy": "bass-chroma.npy"},
    "demucs": {"align.json": "align-demucs.json", "chordmini-probs-inst-t.npy": "chordmini-probs-nonvocal-t.npy",
               "chordmini-probs-nodrums-t.npy": "chordmini-probs-nodrums-t.npy", "bass-chroma.npy": "bass-chroma.npy"},
    "mix": {"align.json": "align-mix.json", "chordmini-probs-inst-t.npy": "chordmini-probs-harm-t.npy",
            "bass-chroma.npy": "bass-chroma-mix.npy"},
}

if len(sys.argv) > 3:
    name = sys.argv[3]
    if name not in ("spleeter", "scnet"):
        sys.exit("Expected spleeter or scnet")
    files = {f: f"{name}/{f}" for f in VARIANTS["rof"]}
    VARIANTS = {name: files}
    FILES = SHARED + list(files.values())

slugs = [s for s in sorted(os.listdir(f"{S}/dataset/songs"))
         if os.environ.get("ONLY", s) == s and os.path.isfile(f"{S}/dataset/songs/{s}/song.mp3")]
if len(sys.argv) > 2 and sys.argv[2] == "download":
    for slug in slugs:
        os.makedirs(f"{S}/raw/{slug}", exist_ok=True)
        for f in FILES:
            if not os.path.isfile(f"{S}/raw/{slug}/{f}"):
                os.makedirs(os.path.dirname(f"{S}/raw/{slug}/{f}"), exist_ok=True)
                subprocess.run(["modal", "volume", "get", "audio-spike", f"/songs/{slug}/{f}", f"{S}/raw/{slug}/{f}"],
                               check=len(sys.argv) > 3, capture_output=True)

for name, files in VARIANTS.items():
    v = f"{S}/v-{name}"
    os.makedirs(f"{v}/results", exist_ok=True)
    for link in ("dataset", "lyrics"):
        if not os.path.islink(f"{v}/{link}"):
            os.symlink(f"../{link}", f"{v}/{link}")
    for slug in slugs:
        raw = os.path.abspath(f"{S}/raw/{slug}")
        if not os.path.isfile(f"{raw}/{files['align.json']}"):
            continue
        os.makedirs(f"{v}/results/{slug}", exist_ok=True)
        for want, have in [(f, f) for f in SHARED] + list(files.items()):
            dst = f"{v}/results/{slug}/{want}"
            if os.path.lexists(dst):
                os.remove(dst)
            os.symlink(f"{raw}/{have}", dst)
    print(f"v-{name}: {len(os.listdir(f'{v}/results'))} songs")
