# Audio import spike scripts

The scripts behind `docs/audio-import-spike.md` (#202), kept as the starting point for audio import (#94). They are throwaway spike code: not part of the app, its build or its checks, and not tested.

They hold no songs. The recordings and sheets come from a checkout of the private `sheetlibrary-dataset`; lyrics and results stay in a work directory outside this repository, since the songs are under copyright.

## Work directory

```
<work dir>/
  dataset/                 a checkout of sheetlibrary-dataset, with the mp3s pulled from LFS
  lyrics/<slug>.txt        the lyrics as a person would paste them (strip_lyrics.py)
  results/<slug>/          what each step writes, downloaded from the Modal volume
  results/shifts.json      how far each recording is transposed from its sheet (transpose.py)
```

## Steps

GPU steps run on Modal (`modal run pipeline.py::<entrypoint>`), on a volume named `audio-spike` that holds `/songs/<slug>/song.mp3`. Set `DATASET` to the dataset checkout; each entrypoint takes `--only <slug>` for one song.

| Step | Command                                                                    | Writes                                                                               |
| ---- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1    | `python strip_lyrics.py <dataset>/songs <work>/lyrics`                     | the lyrics                                                                           |
| 2    | `modal volume put audio-spike <mp3> /songs/<slug>/song.mp3`                | the recordings on the volume                                                         |
| 3    | `modal run pipeline.py::separate_all`                                      | `vocals.wav`, `instrumental.wav`                                                     |
| 4    | `modal run pipeline.py::align_all --lyrics-dir <work>/lyrics`              | `align.json`: when each letter is sung, with MMS and a German model                  |
| 5    | `modal run pipeline.py::beats_chords_all`                                  | `chords.json`: beats and bars (and round 1's BTC chords)                             |
| 6    | `modal run pipeline.py::chord_probs_all`                                   | `chordmini-probs.npy`, `chordmini-meta.json`                                         |
| 7    | `modal run pipeline.py::round3_all`                                        | Demucs stems, `bass-chroma.npy`, ChordMini on two more tracks                        |
| 8    | `modal run pipeline.py::retune_all`                                        | the three tracks at standard pitch, and ChordMini on each                            |
| 9    | `modal volume get audio-spike /songs/<slug>/<file> <work>/results/<slug>/` | the results, locally                                                                 |
| 10   | `python transpose.py <work>`                                               | `shifts.json`                                                                        |
| 11   | `MEDIAN=1 python decode.py <work> write mix-t+inst-t+nodrums-t 1.0 0.5`    | `chords3.json`: one chord per beat, with the top 3                                   |
| 12   | `python place.py <work> mms`                                               | `answer3-mms.txt`: the chord sheet in the photo answer format                        |
| 13   | `python cleanup.py <work>` (optional)                                      | `answer3-mms-claudefree.txt`: Claude's cleanup                                       |
| 14   | `node run-ts.mjs check-answers.ts main <work> answer3-mms`                 | each answer read and checked by the app's reader                                     |
| 15   | `python measure.py <work> answer3-mms`                                     | how many sheet chords on sung lines come out right                                   |
| 16   | `python review.py <work> mms <out.html>`                                   | a review page: the sheet, round 2 and round 3 next to each other, with the recording |

`decode.py <work> grid` compares settings. `cleanup-choices.py` is the Claude cleanup that may only pick among the top chords; it didn't help.

The Python steps need `numpy` and `pyphen`; the Modal images install the rest.

## Comparing models (#209)

Run from `spikes/audio-import` with `W` set to the absolute work directory and `DATASET` set to `$W/dataset`. Start with steps 1–2 above. For the separation comparison, `modal run pipeline.py::models_all --lyrics-dir "$W/lyrics"` replaces steps 3–8. It runs all three inputs, including the original separators for comparison. Skip this if the volume already has those results.

For the chosen input (no separation), run XLS-R on the full mix. `align_more` adds word times to `align-mix.json` alongside MMS. For one song, use a dataset with just that song and add `--only "$slug"` to the Modal runs.

```sh
modal run pipeline.py::align_more --lyrics-dir "$W/lyrics" --aligners xlsr --vocals song.wav
python -I assemble.py "$W" download
V="$W/v-mix"
python -I transpose.py "$V"
for a in mms xlsr; do
  ALIGNER="$a" MEDIAN=1 python -I decode.py "$V" write mix-t+inst-t 1.0 0.5
  python -I place.py "$V" "$a"
  node run-ts.mjs check-answers.ts main "$V" "answer3-$a"
done
for tol in 8 16 0; do
  TOL="$tol" python -I measure.py "$V" answer3-mms answer3-xlsr
done
```

`assemble.py` links each variant to files in `$W/raw`. It skips existing downloads. If you already downloaded MMS, refresh each changed file before decoding:

```sh
modal volume get --force audio-spike "/songs/$slug/align-mix.json" "$W/raw/$slug/align-mix.json"
```

In `v-mix`, `inst-t` means the harmonic part of the mix. To reproduce the other MMS scores, use `v-rof` or `v-demucs` with `mix-t+inst-t+nodrums-t`. The three tolerances give close, loose and exact syllable scores. Only the diagnostic rows use MMS times for both answers.

For the other candidates, replace `xlsr` throughout the comparison with `qwen`, `de`, `nemo`, `whisper` or `mfa` and refresh the cached files. `models_all` already ran `de`. Qwen3 takes the whole song (up to five minutes). For Qwen3, Whisper and Montreal the script spaces each word's letters evenly between its boundaries. NeMo splits each timed token across its letters.

### Final comparison: Spleeter and SCNet-large

After `models_all`, run the following once for each separator (`spleeter` or `scnet`). The mix, beat and key inputs are shared. As above, use a fresh work directory or refresh cached downloads after a rerun.

```sh
sep=spleeter
modal run pipeline.py::four_tracks --lyrics-dir "$W/lyrics" --separator "$sep"
python -I assemble.py "$W" download "$sep"
V="$W/v-$sep"
python -I transpose.py "$V"
for a in mms nemo; do
  ALIGNER="$a" MEDIAN=1 python -I decode.py "$V" write mix-t+inst-t+nodrums-t 1.0 0.5
  python -I place.py "$V" "$a"
  node run-ts.mjs check-answers.ts main "$V" "answer3-$a"
done
for tol in 8 16 0; do
  TOL="$tol" python -I measure.py "$V" answer3-mms answer3-nemo
done
```
