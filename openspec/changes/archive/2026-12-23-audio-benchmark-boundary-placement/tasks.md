# Tasks

## 1. Held chords

- [x] 1.1 Count a held chord once across breaks and sections in `chords.ts`, restarting only after skipped passages. In the retained-lines comparison, also restart at breaks. Update the tests that expect a restart. Verify with tests for "A chord continues across lines and sections", an unsure passage and retained lines after a break.
- [x] 1.2 Verify with a test in `compare.test.ts` that the review comparison skips a verse opening that only one sheet writes again.

## 2. Changes across a break

- [x] 2.1 Match runs at the edge of a break in both directions in `align.ts`. Verify with a test for each scenario under "Changes just across a break", under both chord rules.
- [x] 2.2 Verify with tests that a tie never takes a right match from its own sung line, that an unsure passage blocks a crossing, and that "keeps sung matches in playing order across instrumental breaks" still passes.
- [x] 2.3 Count crossed sung changes as recognized without an exact or within-one hit. Report `crossed` by song and overall. Verify with tests in `score.test.ts` and `run.test.ts`, including that a crossed chord is not a highlight error.
- [x] 2.4 Set `scoringVersion` to 4 with a comment on what changed. Describe both rules and `crossed` in `docs/audio-benchmark.md`.

## 3. Rescore

- [x] 3.1 Rescore `2026-12-23T11-04-06.243Z` offline with versions 3 and 4. Verify `run.json` and `summary.json` are unchanged by checksum.
- [x] 3.2 List each crossing in the ten complete inputs and check it against the two sheets. Verify `bB0NKlzuY6tc` line 24 and `OjrfbVzess_1` line 15 each have one crossing, `OjrfbVzess_1` line 16 has no error at its opening, and the changes skipped in that song's break still count as missing.
- [x] 3.3 Record the counts for versions 3 and 4 by sheet ID in `docs/audio-benchmark.md`, for both chord rules and with missing repeats shown separately.
- [x] 3.4 Verify `pnpm --filter web test scripts/audio-benchmark`, type checking, lint, formatting and `openspec validate --strict` pass.

## Workflow follow-up

- Commit the saved run in `sheetlibrary-dataset` if it is still uncommitted.
- Open a PR that closes #224, then archive the change after merge.
