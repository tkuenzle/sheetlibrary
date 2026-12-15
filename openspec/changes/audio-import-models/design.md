# Design

## Context

The spike's scripts are in `spikes/audio-import/`, and its results in `docs/audio-import-spike.md`. The ten songs are in `sheetlibrary-dataset`. A full run of the ten songs costs about $1 of GPU time, so the owner's time listening is what limits the number of runs.

## Decisions

**Aligners only on the Demucs vocals.** The product should use Demucs if it can, so a winner found on BS-RoFormer's vocals would be found on audio the product won't use. Pairing each aligner with both vocal tracks was the alternative; it doubles the listening. BS-RoFormer comes back only if no aligner passes on the Demucs vocals, and only after its licence is confirmed.

**MMS checks the vocals once.** If a candidate fails on the Demucs vocals, it isn't clear whether the aligner or the vocals are to blame. So MMS, placed as in round 3, runs once on the Demucs vocals first. If it doesn't pass, the vocals are the problem and the spike stops to say so. This is internal evaluation; the owner allowed it.

**The measure stays as it is.** `measure.py` compares letter positions: a sheet chord counts as right if the answer plays it within 8 letters (16 for "loose"). The sheet's chords get no times on that path, so every candidate is measured the same way, and the aligner only changes the answer, which is what's measured. Only the diagnostic rows ("model", "top3") time the sheet's chords, with MMS's times from the spike. An exact-syllable count (`TOL=0`) is reported as well, but doesn't decide.

**The first to pass wins.** Candidates run in the proposal's order. The first one that passes is judged by ear against MMS, and the rest are not tried. Points within 2 of each other are noise: about 70 settings were tried on these songs.

**The aligner is a setting everywhere.** `decode.py` reads MMS's word times for averaging repeats (`repeat_average`) and for the diagnostic sheet times (`sheet_events`), whatever aligner `place.py` was given. Every step that reads word times takes the aligner as a setting, so no MMS times leak into a candidate's run. The diagnostic rows keep MMS's times, as above.

**Phonemes for the XLS-R model.** espeak-ng turns each lyric word into phonemes with its German voice, and the model aligns those. Each phoneme keeps the word it came from, so word times come out as before. Letter times within a word are spread over the word's phonemes in order, since `place.py` puts chords on syllables.

## Risks / Trade-offs

- [espeak-ng reads Swiss German spelling as Standard German, such as "chunnsch" or "gsi"] → The spike found Swiss German spelling close to how it sounds in German. The measure and listening will show it.
- [Demucs's vocals keep more of the band than BS-RoFormer's] → The MMS check shows this before any candidate runs.
- [espeak-ng is GPL-3] → It runs on the server and is never shipped, so the GPL asks nothing of us. The write-up says so.
