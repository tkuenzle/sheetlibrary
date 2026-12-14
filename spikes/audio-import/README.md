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
