# Tasks

## 1. Scoring

- [x] 1.1 Write the scoring in `apps/web/scripts/photo-benchmark/`: align the words of two sheets, cost words, punctuation and case, chords and chord places, section and line breaks, labels and the title, score against an empty answer, and give the points lost by kind. Verify with tests for each scenario in the spec, on made-up and public-domain lines

## 2. The photos

- [x] 2.1 Add `sharp` to `apps/web` and `ImageTools` for Node that turn a photo upright, resize it and encode a JPEG. Verify with a test that a large photo with an orientation tag comes out upright, at `LONG_EDGE`, as a JPEG

## 3. The script

- [x] 3.1 Read through the benchmark endpoint: post a song's shrunk photos with the key, and give the returned sheet and its usage, or an error for a refused or failed request. Remove the setups and the direct call. Verify with tests on a stubbed fetch, including a 401 and a server error
- [x] 3.2 Rework the run: one deployment URL and photo variant, three readings per song, and `runs/<date>-<deployment>[-<variant>]/` with `run.json`, the returned sheets and `result.json` per sheet id. Verify with tests on a temporary test set and a fake reader, including the deployment names for production, a preview and localhost
- [x] 3.3 Score a saved run again from its saved sheets, without calling the endpoint. Verify with a test that an unchanged run gives the same results
- [x] 3.4 Print the summary as Markdown: per sheet id the mean, range and points lost by kind, cost and time; the overall mean, the worst song, failed readings, and readings without a known cost. Verify with a test that it holds no title or lyrics
- [x] 3.5 Rework `scripts/photo-benchmark.ts`: `--url`, production by default, and the key from `PHOTO_BENCHMARK_KEY`. Keep only `shrink.ts` from the app in `tsconfig.node.json`. Update the usage comment and the test set's README. Verify end to end against local dev with the fake model and a key in `.dev.vars`, on a clone of the test set
- [x] 3.6 Verify `just check` passes
- [x] 3.7 Stop at a refused key: check the key with a request without photos before a run, and stop a run at a 401, keeping what it wrote. Verify with tests for a wrong key before a run (nothing written, no reading) and a 401 during a run, and against local dev with a wrong key

## 4. The baseline

- [x] 4.1 Owner: run against production on the raw photos, with production's benchmark key. Commit the run to the test set, and add the printed summary to `docs/photo-benchmark.md`. Verify the doc names songs only by sheet id

## Workflow follow-up

- Archive the change once the PR is merged and the baseline is in.
