# Proposal

## Why

There is no way to tell whether a change to the model, the prompt or the photos makes photo imports better or worse. The spike judged each answer by hand against a pass-or-fail bar. With the test set (#191) and the benchmark endpoint (#196) in place, a script can score every song the same way, and give a number that shows small gains and losses.

## What Changes

- A script on the owner's Mac sends the test set's photos to a deployment's benchmark endpoint, three times per song, and scores each sheet it gets back against the song's expected sheet. The deployment is production by default, or a preview or local dev given by its URL.
- Photos are shrunk as the app shrinks them before they are sent, so the score is what users of that deployment get.
- Each answer gets a score from 0 to 100: the share of what matters that came out right. Mistakes cost points by kind: a wrong chord costs more than a wrong word, a chord on the wrong syllable less than a wrong chord, punctuation little. Each score shows how many points each kind of mistake took.
- The script also reports the cost the endpoint gives and the time it waited, outside the score.
- The returned sheets and the results per song go in the private test set. This repo gets only counts, in `docs/photo-benchmark.md`, with songs named by sheet id.
- The first result is a baseline: production as it runs today, Opus 5.5 at low effort, on raw photos.
- Another model or prompt, such as GPT 6.2 sol (#192), is measured on the preview of the pull request that builds it.

## Capabilities

### New Capabilities

- `photo-benchmark`: scoring photo import answers against the test set, and the script that runs a deployment and reports quality, cost and time.

### Modified Capabilities

None.

## Impact

- `apps/web/scripts/`: the new script and its tests, and a `photo-benchmark` entry in `apps/web/package.json`.
- A new dev dependency to shrink photos in Node, `sharp`. `tsconfig.node.json` includes the app's `shrink.ts`.
- A run uses the deployment's benchmark key (#196).
- `sheetlibrary-dataset`: a new `runs/` folder.
- `docs/photo-benchmark.md`: new.
