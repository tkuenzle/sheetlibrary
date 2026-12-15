# Tasks

## 1. Licences

- [ ] 1.1 Read the licence at its source for the beat-this weights, the XLS-R phoneme model and the data it was trained on, espeak-ng, and Demucs's `htdemucs_ft` weights. Verify each one is noted with a link and whether it allows commercial use, and tell the owner at once if beat-this doesn't

## 2. Demucs vocals

- [ ] 2.1 Make the aligner a setting of every script step that reads word times (`decode.py`, `place.py`, `measure.py`, `review.py`), with the diagnostic rows kept on MMS. Verify round 3 with `mms` gives the same numbers as in `docs/audio-import-spike.md`
- [ ] 2.2 Write Demucs's vocal track for every song and align it with MMS. Verify each word of each song has a start time
- [ ] 2.3 Give ChordMini a third track without BS-RoFormer: Demucs's bass, drums and other added together, or none, whichever scores higher. Run the round 3 pipeline with MMS on the Demucs vocals. Verify "close" is within about 2 points of 83%, or stop and tell the owner the vocals are the problem
- [ ] 2.4 Update `spikes/audio-import/README.md` for the new steps. Verify each command in it runs as written on one song

## 3. Aligners

- [ ] 3.1 Align the lyrics with the XLS-R phoneme model, via espeak-ng's German phonemes, in 20 s windows as in the spike. Verify each word of each song has a start time
- [ ] 3.2 Run round 3 with it and measure "close", "loose" and exact syllables. Verify the numbers are noted per song, and whether it passes
- [ ] 3.3 If it fails, do the same with Qwen3-ForcedAligner, then the German wav2vec2 model, then the fallbacks, stopping at the first that passes. Verify each one tried is noted with its numbers
- [ ] 3.4 Show the owner the passing aligner next to MMS on the Demucs vocals, with the recording. Verify the owner's verdict is noted

## 4. Write-up

- [ ] 4.1 Write up in `docs/audio-import-models.md` the models chosen, their licences, time and cost per song, and the numbers of every candidate, without quoting lyrics. Verify it names no song except by sheet id
- [ ] 4.2 Send the owner the results as files. Verify no audio, lyrics or results are in the repository
