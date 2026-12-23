# Proposal

## Why

Audio import misses many chords in intros, breaks and outros. On the ten tuning songs with complete lyrics, the latest run has 71 right, 1 wrong, 87 missing and 18 extra instrumental changes under simplified scoring. 27 of the missing changes fall where no passage was found, often because a sung word was timed across the break. Others are lost when an instrumental passage keeps only one chord per bar, even where the same changes come two to a bar in the sung chorus.

## What Changes

- Find a break from the times of the sung letters, so a word stretched across a break no longer hides it or collects the break's chords.
- When a break falls inside a line's time, place it on the side of the line where most of the line was sung.
- Write instrumental chords the way sung chords are written: each change the import hears, with a held chord written once. Drop the one-chord-per-bar rule.
- Save each benchmark job's chord per beat, bar lines and letter times in the private run, and report sung and instrumental edits separately.
- First measure how much the gap errors and the bar rule each cost. If the bar rule turns out not to matter, revisit this proposal before changing it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `audio-import`: instrumental passages are found from letter times, keep each heard change and sit on the right side of a line.
- `audio-benchmark`: runs keep beat-level evidence, and reports split sung and instrumental edits.

## Impact

- `services/audio-import/place.py` and its tests.
- `services/audio-import/measure.py` and `benchmark.py` for the saved evidence.
- `apps/web/scripts/audio-benchmark/` for the saved job shape and the report.
- `docs/audio-benchmark.md` for the results. Two benchmark runs on Modal, about $0.55 each for 17 jobs.
- Missing repeats (#205) stay out of scope. Results use complete lyrics.

## Open Questions

- The intro of `UUQemVkVs0Ca` lasts 2.2 seconds and an outro of `rReT3wMydSmf` was not found. Should passages shorter than four seconds count?
- Should an instrumental line still wrap after eight chords, or wrap at bar lines?
- Should a chord held from the last sung line into a break also open the break?
