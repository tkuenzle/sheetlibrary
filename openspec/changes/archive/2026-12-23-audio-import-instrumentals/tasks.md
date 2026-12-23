# Tasks

## 1. Evidence and report

- [x] 1.1 Save each letter's end time beside its start in `align.py`. Verify `just audio-test` passes with letter ends in the placement fixtures.
- [x] 1.2 Have `place.py` write the chosen chord per beat to a side file. Have `measure.py` return it with the bar lines and letter times. Verify with a test in `test_measure.py`, and check that the deployed `process` result is unchanged.
- [x] 1.3 Accept the optional evidence in the benchmark job and save it in `run.json`. Verify `pnpm --filter web test scripts/audio-benchmark` passes and rescoring `2026-12-23T07-12-39.541Z` still gives its saved summary.
- [x] 1.4 Report right, wrong, missing and extra changes separately for sung and instrumental changes, by song and overall, keeping `scoringVersion` 3. Verify with a test for the "short intro and a wrong verse chord" scenario.
- [x] 1.5 Describe the evidence and the split in `docs/audio-benchmark.md`.

## 2. Measure the current placement

- [x] 2.1 Run the benchmark on the ten tuning songs with placement unchanged. Verify all jobs succeed and every complete reading has evidence.
- [x] 2.2 For each reviewed passage, count the reviewed changes, the changes heard over that time and the changes written. Split missing changes into gap errors and bar-step losses. Check whether letter gaps show the breaks in `bB0NKlzuY6tc`, `OjrfbVzess_1` and `UUQemVkVs0Ca`. Record the counts by sheet ID in `docs/audio-benchmark.md`.
- [x] 2.3 If the bar step accounts for few missing changes, or letter gaps miss the breaks, stop and revisit the proposal with the user before group 3.

## 3. Breaks from letter times

- [x] 3.1 Find breaks from more than four seconds between one letter's end and the next letter's start, even inside a word. Keep chords starting in a break off sung syllables. Verify with a test for "A word timed across a break".
- [x] 3.2 Put a break that falls inside a line on the side with more of that line's letters. Verify with tests for a break before and after a line, and that sung chords on both sides keep their syllables.

## 4. Instrumental chords

- [x] 4.1 Replace the one-chord-per-bar step with one chord per run of the decoded chord, skipping no-chord beats. Verify with tests for "Two chords in a bar", "Intro played twice" and a chord held across bars.

## 5. Compare

- [x] 5.1 Run the benchmark again. Using complete lyrics and scoring version 3, compare instrumental right, wrong, missing and extra changes with group 2. Also compare sung F1, placement on the lines on both sides of each break, and new passages with no reviewed break. Verify the line times of `bB0NKlzuY6tc` and `OjrfbVzess_1` no longer stack break chords on one syllable. Record the results by sheet ID in `docs/audio-benchmark.md`.
- [x] 5.2 Verify `just audio-test`, the audio benchmark web tests, formatting and `openspec validate --strict` pass.

## Workflow follow-up

- Commit the private runs and reports in `sheetlibrary-dataset`.
- Open a PR that closes #219, then archive the change after merge.
