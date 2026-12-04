# Proposal

## Why

The benchmark (#102) should measure photo import as it runs in production, not a copy of it on the Mac. `POST /api/photo-import` only takes signed-in browsers on the site's own pages, and says nothing about what a reading cost. A script can't use it without working around its checks.

## What Changes

- A new endpoint, `POST /api/benchmark/photo-import`, reads photos through the same pipeline as `/api/photo-import`. It answers with the sheet, plus the model that answered, the tokens and the cost.
- It takes only a benchmark key, never a session. Production and the preview each have one key, kept as a Worker secret and set by a `just` recipe with the owner's Cloudflare login. There is no page or table for keys: they are not a feature for users.
- Reading photos now gives the tokens and the model that answered, and the cost from list prices kept next to the model. `/api/photo-import` drops them, so its answer stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `photo-import`: adds the benchmark endpoint, its key, and what it answers.

## Impact

- `apps/web/app/photos/`: the model gives a reading with usage; the reading of a request is shared by both endpoints.
- `apps/web/app/routes/`: a new route for the benchmark endpoint.
- `apps/web/wrangler.jsonc`: a new secret, `PHOTO_BENCHMARK_KEY`, in production and the preview.
- `justfile`: a recipe that sets a new key for an environment.
- PR #195 (#102) changes to call this endpoint instead of the model.

## Open Questions

- Should the endpoint limit how often it can be called, beyond the Anthropic key's spending cap?
