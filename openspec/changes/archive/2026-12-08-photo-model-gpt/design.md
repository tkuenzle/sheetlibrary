# Design

## Context

`pickPhotoModel` picks a `PhotoModel` from `PHOTO_MODEL`: `claude` in production and previews, `fake` locally and in the end-to-end tests. `claudePhotoModel` streams one Messages API call through the AI gateway, with the gateway token in `cf-aig-authorization`. It turns any stop other than `end_turn` into a thrown error, which the endpoints already answer as a failed request. It returns the text, the model that answered, the tokens and the cost from its own price table. `PHOTO_GATEWAY_URL` ends in `/anthropic`.

All pull requests share one preview Worker, and each PR's `wrangler.jsonc` sets the vars of its own preview version. Secrets are shared by every preview version, and a deploy fails when a required secret is missing.

## Goals / Non-Goals

**Non-Goals:**
- A fallback when GPT refuses (see the spec).
- Choosing the model per request. The benchmark measures deployments as they run.
- Removing the Claude model. It stays next to GPT, so a switch either way is a change to `PHOTO_MODEL` and a key.

## Decisions

### The Responses API through the gateway's OpenAI route

`gptPhotoModel` uses the `openai` SDK with `baseURL` `<PHOTO_GATEWAY_URL>/openai`, the OpenAI key as the SDK's API key (sent in `Authorization`), and the gateway token in `cf-aig-authorization`. It streams one `responses` call and waits for the final response, since reasoning on a hard song can take a while. It passes the request's signal, so a closed dialog stops the call.

The input mirrors the Claude call: the prompt as instructions, then per page a text "Page N" and the photo as a base64 data URL. Each photo asks for `detail: "original"`, the highest level, so GPT gets the same 2236 px photos as Opus. `high` caps a photo at about 2,500 patches of 32 px, and a 2236 × 1677 photo has about 3,700. Reasoning effort is `low`. It started at `high`, which made the full run too slow, as the risk below expected, and `medium` still took 16 s per reading against Opus's 6 s. `store: false` keeps OpenAI from storing the response for later turns. Prompt caching is off (`prompt_cache_options: { mode: "explicit" }` with no cache points): OpenAI would otherwise cache the prompt and the photos for at least 30 minutes. Each song's photos are new, so users would pay the cache write premium every time, and the benchmark's second and third readings would hit the cache and look cheaper than any user's. Claude caches only when a request asks for it, and the Claude call doesn't.

The reading fails when the response's status isn't `completed`, or when its output holds a refusal. The text is the joined output text. Usage gives input and output tokens, with reasoning counted as output, as for Claude. The cost comes from a price table for `gpt-6.2-sol` in the GPT model's file, at $2 / $10 per million tokens as OpenAI's pricing page lists it. The response may name a dated snapshot, such as `gpt-6.2-sol-2026-11-20`, which gets its model's price.

Alternative: Chat Completions. Older and still served, but newer models and reasoning settings come to the Responses API first.

Alternative: `fetch` without the SDK. One less dependency, but the stream, the abort and the error types would be ours to write and test.

### One gateway URL, one route per model

`PHOTO_GATEWAY_URL` becomes the gateway's base, `…/sheetlibrary`, in both environments. Claude adds `/anthropic` and GPT adds `/openai`. The gateway needs no change: it serves every provider on the same gateway, and its logs are off for all of them.

Alternative: a second URL var. Two values that must point at the same gateway, for no gain.

### Keys per environment

`OPENAI_API_KEY` is a Worker secret like `ANTHROPIC_API_KEY`, with one key for the preview and one for production. The PR adds it to the preview's required secrets only. Production gets it only if GPT wins, so production never needs a key it doesn't use. `pickPhotoModel` throws when the chosen model's key is missing, as it throws for an unknown `PHOTO_MODEL`.

### One song in its own run folder

`--song <sheet id>` keeps only the song whose expected sheet has that id, and reads it three times as a full run does. The run goes in `runs/<date>-<deployment>[-<variant>]-<sheet id>/`, so a quick check doesn't block the full run of the same day, which refuses to write over a run. `run.json` records the song. An id that no song has stops the script before the key check, so nothing is written and the endpoint isn't called. The id is taken as given: one song, not a list.

Alternative: a copy of the test set with one song. Works without code, but it's easy to get wrong and the run doesn't say it was partial.

## Risks / Trade-offs

- [High reasoning was too slow on the full run, medium too slow against Opus, and low may read worse] → The run on low is compared with Opus on the same prompt, the one from #200. The run on medium, before #200, shows what low gave up, apart from the German note names.
- [The prompt was tuned for Claude] → Run it as is first. A second version keeps the answer format, so the reader and the scores don't change.
- [The OpenAI price is only known from third-party sites] → Check it against OpenAI's pricing page before the run, since the benchmark's cost comes from the price table.
- [Other PRs' previews keep running Claude, so the preview runs different models] → Each preview version runs its PR's vars. The run names this PR's preview and its commit.

## Migration Plan

1. The owner makes an OpenAI key for the preview, with a spending cap, and sets it as `OPENAI_API_KEY` on the preview Worker before the PR's first push that requires it.
2. The PR's preview runs GPT. The benchmark runs it on the raw photos, and the run goes in `docs/photo-benchmark.md` with the commit the preview ran.
3. The owner and Claude decide whether to switch from the numbers.
4. If GPT wins: a production key, `OPENAI_API_KEY` in production's required secrets, `PHOTO_MODEL` `gpt` in production. If it loses: revert the GPT code, the dependency, the preview's `PHOTO_MODEL` and its required secret, and the `photo-import` spec delta. Keep the gateway URL change, `--song` and the run.
5. Merge with a merge commit, never a squash, so the commit the preview ran stays in main's history.

Rollback after a switch: set production's `PHOTO_MODEL` back to `claude`.
