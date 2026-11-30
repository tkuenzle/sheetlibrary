# Tasks

## 1. Scoring

- [x] 1.1 Write the scoring in `apps/web/scripts/photo-benchmark/`: align the words of two sheets, cost words, punctuation and case, chords and chord places, section and line breaks, labels and the title, score against an empty answer, and give the points lost by kind. Verify with tests for each scenario in the spec, on made-up and public-domain lines

## 2. The request and the photos

- [x] 2.1 Split `claudePhotoModel`: one part sends the request with a given model and effort and returns the text, the tokens and the model that answered; the app keeps Opus 5.5 at low effort and gets text as before. Verify the existing tests pass and a new one checks the tokens and model
- [x] 2.2 Add `sharp` to `apps/web` and `ImageTools` for Node that turn a photo upright, resize it and encode a JPEG. Verify with a test that a large photo with an orientation tag comes out upright, at `LONG_EDGE`, as a JPEG

## 3. The script

- [x] 3.1 Write the run: a setups table with `opus-5.5-low` and its list prices, read each song of a photo variant three times, score each answer and write `runs/<date>-<setup>/` with `setup.json`, the raw answers and `result.json` per sheet id. Verify with tests on a temporary test set and a fake model
- [x] 3.2 Score a saved run again without calling the model. Verify with a test that changes nothing in the answers and gives the same results
- [x] 3.3 Print the summary as Markdown: per sheet id the mean, range and points lost by kind, cost and time; the overall mean and the worst song. Verify with a test that it holds no title or lyrics
- [x] 3.4 Add `scripts/photo-benchmark.ts` with a usage comment, reading the gateway URL, token and API key from the environment, and a `photo-benchmark` entry in `apps/web/package.json`. Add how to run it to the test set's README. Verify it runs end to end with the fake setup on a clone of the test set
- [x] 3.5 Verify `just check` passes

## 4. The baseline

- [ ] 4.1 Owner: create a gateway token and an Anthropic API key with a spending cap for the script, and set them on the Mac. Verify a one-song run gets an answer
- [ ] 4.2 Run Opus 5.5 at low effort on the raw photos, commit the run to the test set, and add the printed summary to `docs/photo-benchmark.md`. Verify the doc names songs only by sheet id

## Workflow follow-up

- Archive the change once the PR is merged and the baseline is in.
