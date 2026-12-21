# Proposal

## Why

The recording can differ from the printed sheet in key, repeats and chords. To tune audio import and its highlights, we need to know what a musician would fix before playing along and how often the editor offers the fix (#210).

## What Changes

- Pilot review on two existing recordings, one with a missing repeat. Start from a copy of the printed sheet in the recording's key. Let the reviewer replay a line, edit chords and their positions, copy repeats, add instrumental passages and mark uncertain passages. Hide model confidence and highlights. No manual timestamps are needed.
- Save one independent reference per recording, with the preferred chords and all repeats written out. Test complete lyrics separately from copies with repeats removed. Measure how much an omission affects the remaining lines. Handling missing repeats belongs to #205.
- Let the reviewer revisit disagreements by ear after a run. Reveal the import on request and save corrections separately from the first review.
- Count wrong, missing and extra chord changes in order. Score simplified and exact chords separately: G matches G7 only in the simplified score. Keep diminished, augmented and suspended chords distinct. Equivalent spellings match in both.
- Exclude uncertain passages from quality scores and report how much was skipped. Count all highlights toward review effort.
- For correct changes on sung lines, report how many land on the right syllable and how many land within one syllable. Report precision, recall and F1 for the right chord on the right syllable under both scoring rules.
- Show the share highlighted, how many wrong chords it catches, how often a highlight is wrong and how often an unmarked chord is wrong. Count how often the correct alternative exists and how often the editor offers it in one tap. Compare highlight rates from 10% to 30% in five-point steps using the same saved guesses.
- Report results per song and overall, with changes since the previous run. Show failures, elapsed time, GPU time and estimated cost separately.

## Capabilities

### New Capabilities

- `audio-test-set`: Review and keep playable reference sheets and lyric variants for recordings.
- `audio-benchmark`: Score imported sheets, highlights and alternatives against those references.

### Modified Capabilities

## Impact

The review tool and benchmark use the existing audio import service. Recordings, lyrics, references and detailed runs stay in the private `sheetlibrary-dataset`. Public summaries identify songs only by sheet ID. Photo references and scoring stay unchanged.

Use the existing songs for tuning. Reserve fresh songs for an independent test.

## Open Questions

- After the pilot, how many more songs are practical to review for tuning and independent testing?
