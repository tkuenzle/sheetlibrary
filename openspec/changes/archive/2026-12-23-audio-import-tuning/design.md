# Design

## Context

In `music.py`, librosa estimates a fraction of a bin at 36 bins per octave. The pitch shift treats that number as a fraction of a semitone. The spike used the same settings, so its reported offsets need fresh measurements.

## Goals / Non-Goals

Make one tuning decision before choosing chords. Keep the existing chord model, beat timing and likelihood calculation.

## Decisions

**Measure in semitones.** Use 12 bins per octave for both estimation and shifting. Dividing the old estimate by three would still lose which third of a semitone the pitch was in. Use offsets from −50 cents inclusive to +50 exclusive. An exact midpoint is 50 cents flat of the higher note.

**Tune the frequency analysis.** Estimate once from the harmonic part of the mix. Use that offset to analyze all four original tracks. This avoids three audio conversions and improved both pooled scores in the ten-song comparison. ChordMini uses 24 bins per octave and the bass uses 12, so the same offset in semitones spans twice as many bins for ChordMini.

**Average the corrected tracks directly.** `decode.py` currently moves each track by up to a semitone to match the original mix. That can undo the correction. Drop the original mix prediction once the comparison is complete. Using the corrected scores throughout keeps the key, chosen chords and alternatives together without renaming chords after decoding.

## Risks / Trade-offs

- Estimates can vary near halfway. Test the exact tie with a known offset and check the estimator separately with generated audio on both sides.
- The saved answers lack individual track scores. Compare the units fix, removal of the original mix alignment and bass correction in stages on fresh imports. A reviewed key can differ from the nearest pitch. Report any disagreement with the measured offset and keep the review fixed.
