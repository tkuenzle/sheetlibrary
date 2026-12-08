# Tasks

## 1. The gateway URL

- [x] 1.1 Make `PHOTO_GATEWAY_URL` the gateway's base in both environments of `wrangler.jsonc`, and have `claudePhotoModel` add `/anthropic`. Update the comment in `infra/ai-gateway.tf`. Verify the Claude model's tests pass with the base URL and expect calls to `…/anthropic`

## 2. The GPT model

- [x] 2.1 Check the `gpt-6.2-sol` price, the highest image `detail` and how a refusal shows in the Responses API against OpenAI's own docs. Note what differs from the design in the PR
- [x] 2.2 Add `openai` to `apps/web`. Verify `pnpm install` and `just check` pass
- [x] 2.3 Write `gptPhotoModel` as the design says: a streamed `responses` call through `…/openai` with both headers, the prompt, "Page N" and each photo at the highest detail, high reasoning, the signal, and text, model, tokens and cost from the final response. Verify with tests on a stubbed fetch: the request's URL, headers and body, a read answer with its cost, an unknown model without a cost, and an aborted call
- [x] 2.4 Make a refusal or an incomplete response fail the reading. Verify with tests that a refusal and an incomplete response throw, and that the photo import endpoint answers them as a failed request without calling another model
- [x] 2.5 Add `gpt` to `pickPhotoModel` with `OPENAI_API_KEY`, and throw when the chosen model's key is missing. Verify with tests for `gpt`, and for `gpt` and `claude` without their keys

## 3. The preview

- [x] 3.1 Owner: make an OpenAI key for the preview with a spending cap, and set it with `wrangler secret put OPENAI_API_KEY --env preview`. Verify `wrangler secret list --env preview` shows it
- [x] 3.2 Add `--song <sheet id>` to the benchmark: read only that song, three times, into `runs/<date>-<deployment>[-<variant>]-<sheet id>/` with the song in `run.json`, and stop before the key check for an id no song has. Update the usage comment. Verify with tests for a one-song run among two songs, its folder name, and an unknown id that writes nothing and reads nothing
- [x] 3.3 Set the preview's `PHOTO_MODEL` to `gpt` and add `OPENAI_API_KEY` to its required secrets. Update the comments in `wrangler.jsonc` and `photo-model.server.ts`. Verify the preview deploys, and that a `--song` run against it names `gpt-6.2-sol` as the model, with output tokens that include the reasoning

## 4. The run

- [ ] 4.1 Owner: run the benchmark against the PR's preview on the raw photos, with the preview's key. Commit the run to the test set, and add its summary to `docs/photo-benchmark.md` with the commit the preview ran. Verify the doc names songs only by sheet id and counts refused readings
- [x] 4.2 Decide with the owner whether production switches, from the run and the bar in the proposal's open questions. Record the decision and why in `docs/photo-benchmark.md`

## 5. The outcome

- [ ] 5.1 If GPT wins: check how long OpenAI and Anthropic keep API data, and note it in the PR. The owner sets a production OpenAI key with a spending cap. Set production's `PHOTO_MODEL` to `gpt` and add `OPENAI_API_KEY` to its required secrets. Verify `just check` passes and, after the merge, that the production benchmark endpoint names `gpt-6.2-sol`
- [x] 5.2 Not needed: GPT won. If GPT loses: revert the GPT model, its tests, the `openai` dependency, the preview's `PHOTO_MODEL` and required secret, and the `photo-import` spec delta. Keep the gateway URL change, `--song` and the run. Verify `just check` and `openspec validate photo-model-gpt` pass, and that the preview reads with Claude again

## Workflow follow-up

- Merge with a merge commit, not a squash, so the commit the preview ran stays in the history.
- Archive the change once the PR is merged.
