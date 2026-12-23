# Proposal

## Why

Scoring version 3 matches sung lines and instrumental passages separately. A right chord that lands just across the boundary counts as missing on one side and sometimes as extra on the other. A chord held across the boundary counts twice, so an import that writes it once is charged for a missing change.

## What Changes

- Count a held chord once, where it first sounds, even when it is written again after a break or at the start of the next section.
- Match a change, or a short run of changes, that lands just across a break in either direction. It counts as recognized but not exactly placed.
- Report how many changes crossed a boundary, by song and overall.
- Bump the scoring version to 4. Rescore the saved ten-song run offline and record the change from version 3. The original scores stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `audio-benchmark`: held chords count once across breaks and sections, and changes just across a break are matched.

## Impact

- `apps/web/scripts/audio-benchmark/`: `chords.ts`, `align.ts`, `score.ts`, `report.ts` and their tests.
- The review page uses the same held-chord rule, so it stops flagging a held chord that only one sheet writes again.
- `docs/audio-benchmark.md` for the rules and results.
- Audio import itself does not change. No GPU runs.
