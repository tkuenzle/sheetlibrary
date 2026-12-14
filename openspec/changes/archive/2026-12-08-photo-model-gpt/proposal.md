# Proposal

## Why

Photo import reads with Opus 5.5, at about $0.04 per reading. GPT 6.2 sol may read as well for less. The benchmark (#102) can tell, but only for a deployment that runs the model, so GPT has to be built before it can be measured.

## What Changes

- Photo import can read with GPT 6.2 sol, through the same AI gateway, with a new `PHOTO_MODEL` value `gpt` next to `claude`. It reads with low reasoning (high and medium were too slow), the photos at full detail and the current prompt as it is. A second prompt is fine if the answer format stays the same.
- When GPT refuses, the reading fails with an error. No other model is called. Opus never refused on the test set.
- The pull request's preview reads with GPT and gets its own OpenAI key. Production stays on Claude while the PR is open.
- The preview is benchmarked against the Opus baseline on the raw photos: 10 songs, 3 readings each. The run in `docs/photo-benchmark.md` names the commit the preview ran.
- The benchmark can read one song with `--song <sheet id>`, to check a deployment quickly before a full run. Its run is kept apart from a full run's.
- Whether production switches is decided from the numbers. If GPT wins, production gets an OpenAI key and `PHOTO_MODEL` `gpt`. If it loses, the PR reverts the GPT code and keeps the run. It is merged with a merge commit, so the GPT code stays in the history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `photo-import`: a deployment reads with Claude or GPT, and a GPT refusal fails the reading without falling back.
- `photo-benchmark`: a run can read one song.

## Impact

- `apps/web/app/photos/`: a GPT model next to the Claude one, the choice in `pickPhotoModel`, and their tests.
- A new dependency, `openai`.
- `apps/web/wrangler.jsonc`: `PHOTO_GATEWAY_URL` loses its `/anthropic` ending, so each model adds its own route. A new secret, `OPENAI_API_KEY`, for the preview, and for production if GPT wins.
- The owner makes an OpenAI key for the preview, with a spending cap, and sets it before the preview deploys.
- `apps/web/scripts/photo-benchmark`: the `--song` option.
- `docs/photo-benchmark.md`: the GPT run.

## Open Questions

- The bar for switching is decided with the numbers. The starting point: a mean at most 2 points lower, a cost at most 75% of Opus, and no song more than 10 points worse. Decided on 2026-12-08: GPT missed the mean by 0.1 points and lost two songs by more than 10, both on #201's left-out refrains, at 39% of the cost. Production switches; `docs/photo-benchmark.md` has the reasons.
- OpenAI keeps API data for up to 30 days by default, for abuse monitoring. Anthropic likely does the same for this call, since its zero-retention promise leaves out beta features. The spec only covers the site and the gateway.
