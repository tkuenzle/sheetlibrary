# Tasks

## 1. The reading

- [ ] 1.1 Make `PhotoModel` return a reading with the text, the model that answered, the tokens and the cost; the Claude model fills them from the API's answer and list prices by model, the fake with zero usage. Verify with tests for the Claude model's usage, a fallback model's cost and the fake's reading
- [ ] 1.2 Move reading a request into one function shared by both endpoints, returning the answer and the usage; `/api/photo-import` answers as before. Verify the existing photo import tests pass unchanged and its answer has no usage

## 2. The benchmark endpoint

- [ ] 2.1 Add `POST /api/benchmark/photo-import`: the benchmark key in `Authorization: Bearer`, compared in constant time, every request refused without a key set, cookies ignored, the same limits, and the answer with the usage. Verify with tests for each scenario in the spec, including a signed-in request without the key and a request that goes away
- [ ] 2.2 Add `PHOTO_BENCHMARK_KEY` under `secrets.required` for production and the preview, and run `wrangler types`. Verify `just typecheck` passes and local dev still starts without it

## 3. Setting a key

- [ ] 3.1 Add `just benchmark-key [preview]`, which sets a new random key with `wrangler secret put` and prints it once. Document it in the README. Verify with the owner's login that the preview takes the new key and refuses the old one, and production is unchanged
- [ ] 3.2 Owner: set a key for production and the preview before merging. Verify the preview of this PR answers a benchmark request with the key and refuses one without it
- [ ] 3.3 Verify `just check` passes

## Workflow follow-up

- Archive the change once the PR is merged.
- Rework PR #195 (#102) to call this endpoint.
