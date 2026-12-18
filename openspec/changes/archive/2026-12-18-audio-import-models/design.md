# Design

## Context

The spike's scripts are in `spikes/audio-import/`, and its results in `docs/audio-import-spike.md`. The ten songs are in `sheetlibrary-dataset`. A full run of the ten songs costs about $1 of GPU time, so the owner's time listening is what limits the number of runs.

## Decisions

**Separation is settled before the aligners.** No open separator found has weights clearly licensed for commercial use: Demucs's are unclear, Spleeter's README licenses only the code, Open-Unmix's best model is non-commercial, and the others are trained on MusDB or unknown data. So Demucs alone and no separation are both measured with MMS, and the owner picks one with both numbers in hand. The aligners then run only on that input, so the listening isn't doubled. A hosted separator is the fallback if neither will do; training our own isn't realistic without clean multitrack data.

**MMS measures the separation.** If a candidate fails, it isn't clear whether the aligner or its input is to blame. So MMS, placed as in round 3, runs once on each way of separating first. That gives each its cost in points against round 3's 83%. This is internal evaluation; the owner allowed it.

**No separation, with stand-ins.** The aligner gets the full mix. ChordMini hears the mix and its harmonic part from librosa's harmonic/percussive split, which drops most of the drums, in place of the instrumental and the track without vocals and drums. The bass note comes from the mix's own low notes, the same range as the bass track's. All of it is tuned as in round 3.

**The measure stays as it is.** `measure.py` compares letter positions: a sheet chord counts as right if the answer plays it within 8 letters (16 for "loose"). The sheet's chords get no times on that path, so every candidate is measured the same way, and the aligner only changes the answer, which is what's measured. Only the diagnostic rows ("model", "top3") time the sheet's chords, with MMS's times on the same input. An exact-syllable count (`TOL=0`) is reported as well, but doesn't decide.

**The first to pass wins.** Candidates run in the proposal's order. The first one that passes is judged by ear against MMS, and the rest are not tried. Points within 2 of each other are noise: about 70 settings were tried on these songs.

**The aligner is a setting everywhere.** `decode.py` reads MMS's word times for averaging repeats (`repeat_average`) and for the diagnostic sheet times (`sheet_events`), whatever aligner `place.py` was given. Every step that reads word times takes the aligner as a setting, so no MMS times leak into a candidate's run. The diagnostic rows keep MMS's times, as above.

**Phonemes for the XLS-R model.** espeak-ng turns each lyric word into phonemes with its German voice, and the model aligns those. Each phoneme keeps the word it came from, so word times come out as before. Letter times within a word are spread over the word's phonemes in order, since `place.py` puts chords on syllables.

## Risks / Trade-offs

- [espeak-ng reads Swiss German spelling as Standard German, such as "chunnsch" or "gsi"] → The spike found Swiss German spelling close to how it sounds in German. The measure and listening will show it.
- [Demucs's vocals keep more of the band than BS-RoFormer's] → The MMS check shows this before any candidate runs.
- [Aligners trained on speech lose the words under a full band] → The MMS check on the mix shows how much, before the owner picks.
- [espeak-ng is GPL-3] → It runs on the server and is never shipped, so the GPL asks nothing of us. The write-up says so.
