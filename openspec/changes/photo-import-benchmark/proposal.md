# Proposal

## Why

There is no way to tell whether a change to the model, the prompt or the photos makes photo imports better or worse. The spike judged each answer by hand against a pass-or-fail bar. With the test set (#191) in place, a script can score every song the same way, and give a number that shows small gains and losses.

## What Changes

- A script on the owner's Mac runs the test set through a setup (a model, its settings and a photo variant), three times per song, and scores each answer against the song's expected sheet.
- Photos are shrunk as the app shrinks them, the prompt is the app's, and calls go through the AI gateway, so the score is what users get.
- Each answer gets a score from 0 to 100: the share of what matters that came out right. Mistakes cost points by kind: a wrong chord costs more than a wrong word, a chord on the wrong syllable less than a wrong chord, punctuation little. Each score shows how many points each kind of mistake took.
- The script also reports cost and time per song, outside the score.
- The raw answers and the results per song go in the private test set. This repo gets only counts, in `docs/photo-benchmark.md`, with songs named by sheet id.
- The first result is a baseline: Opus 5.5 at low effort on raw photos, as the app runs today.
- The script takes other models without changes to its runner, so #192 can add GPT 6.2 sol.

## Capabilities

### New Capabilities

- `photo-benchmark`: scoring photo import answers against the test set, and the script that runs a setup and reports quality, cost and time.

### Modified Capabilities

None.

## Impact

- `apps/web/scripts/`: the new script and its tests, and a `photo-benchmark` entry in `apps/web/package.json`.
- `apps/web/app/photos/`: the Claude call takes the model and effort and returns tokens and the model that answered, so the app and the script send the same request. Shrinking gets tools that run in Node.
- A new dependency to shrink photos in Node, such as `sharp`.
- A gateway token and an API key with a spending cap, for the script only.
- `sheetlibrary-dataset`: a new `runs/` folder.
- `docs/photo-benchmark.md`: new.

