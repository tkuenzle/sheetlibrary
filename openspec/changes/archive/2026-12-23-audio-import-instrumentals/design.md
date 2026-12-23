# Design

## Context

`place.py` finds a break where the next word starts more than four seconds after the previous word ends. The aligner sometimes stretches a word across a break. The break is then missed, and its chords pile onto that word because they start before the word's end. When the gap falls inside a line, the break goes before the line. A passage then keeps the chord heard longest in each bar. Sung lines use every change from the beat decoder.

Saved runs hold line times and the answer, but not the chord per beat or letter times. This means the bar step's losses can't be measured yet.

## Goals / Non-Goals

**Goals:**
- Measure gap errors and bar-step losses separately before changing placement.
- Use the same chord rule inside and outside singing.

**Non-Goals:**
- Changing the aligner, the beat decoder or the four-second threshold.
- Lyrics that leave out repeats (#205).

## Decisions

**Measure on the current pipeline first.** The first paid run adds evidence only and leaves placement unchanged. For each reviewed passage, compare three lists: the reviewed changes, the changes the decoder heard over that time, and what the bar step wrote. Changes heard but dropped are the bar step's loss. Passages missing or on the wrong side of a line are gap errors. If the bar step loses little, stop and revisit the proposal.

**Save evidence as a side file.** After placing, `place.py` writes the chosen chord for each beat to a separate file. The benchmark's `measure.py` collects it with the bar lines and letter times from the job directory and returns them with the answer. The deployed service never reads the file. Old runs without evidence still rescore.

**Find breaks from letter times.** The aligner will also save when each letter ends, not just when it starts. A break is more than four seconds between the end of one letter and the start of the next, even inside a word. A chord starting in a break is no longer placed on a sung syllable. Alternative: vocal loudness from the separated vocals. That was set aside because a lead instrument in a break can leak into that track. It is the fallback if the evidence shows the aligner holding single letters across breaks.

**Choose the side by letters.** When a break falls inside a line, count that line's letters before and after it. The break goes after the line when more letters come before it, otherwise before. Sung chords keep their own syllables on both sides. Alternative: always before the line, as now. This put the break of `UUQemVkVs0Ca` one line early.

**Instrumental chords follow the decoder.** Take the beats whose middle falls in the passage and write one chord for each run of the same chord, skipping no-chord beats. Guesses average over the run's beats, as for sung chords. The chord sounding as the passage starts opens it, as now. Lines still wrap after eight chords. Alternative: half-bar slots. This would still differ from sung lines and could drop changes on other beats.

**Split the report, keep the scores.** Sung and instrumental counts come from the existing pairing, so totals and `scoringVersion` 3 stay the same.

## Risks / Trade-offs

- [The decoder's short wrong runs now reach instrumentals] → Compare extra instrumental changes with the baseline. The decoder already penalizes one-beat chords.
- [A long held note reads as a break] → Count new passages with no reviewed break, and check sung placement on both sides of each break.
- [Gains fit the ten tuning songs only] → Report them as tuning results. Fresh songs are needed to measure generalization.
- [Two paid runs] → About $0.55 each, since the run also covers the shorter lyrics. Compare on complete lyrics.

## Open Questions

- If letters prove to be stretched across breaks, how long can a single letter last before the rest counts as silence? The evidence from the first run sets this.
