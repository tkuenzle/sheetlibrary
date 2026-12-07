# Tasks

## 1. The prompt

- [x] 1.1 In `photo-answer-prompt.ts`, change the chord rule from copying as printed to English note names, and add the German translations from the spec, with `H7`, `Fis`, `Es`, `B`, `fis7` and `a/e` as examples. Update the comment above the prompt. Verify the prompt's existing tests pass
- [x] 1.2 In `photo-answer-prompt.test.ts`, list each German example with its translation and check that the translation reads as the chord the prompt names. Add a reader test for `[H7]la`. Verify with `pnpm --filter chordsheet test`

## 2. The benchmark

- [x] 2.1 Owner: run the benchmark against this PR's preview and add the run to `docs/photo-benchmark.md`, next to the baseline. Verify the German song's chord-name losses against the baseline, and that no other song gets worse beyond its range
- [x] 2.2 Verify `just check` passes

## Workflow follow-up

- Archive the change once the PR is merged.
