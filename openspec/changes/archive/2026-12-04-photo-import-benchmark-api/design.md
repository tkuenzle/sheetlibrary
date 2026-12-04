# Design

## Context

`handlePhotoImport` in `app/photos/photo-import.server.ts` checks the method, the session and the `Origin`, reads the form, checks the number of photos, calls the `PhotoModel` and reads its text with `readPhotoAnswer`. A `PhotoModel` returns only text. Worker secrets are set by hand with `wrangler secret put`, separately for production and the preview, and listed under `secrets.required` in `wrangler.jsonc`.

## Goals / Non-Goals

**Non-Goals:**
- Keys for users, or more than one key per environment.
- Reporting time: the benchmark measures it from outside, as a user would wait.

## Decisions

### Two thin routes over one reading

The part after the checks moves into one function that both endpoints call: read the form, check the photos, call the model, read the answer. It returns the answer and the usage. `/api/photo-import` answers with the answer only, as now. `/api/benchmark/photo-import` answers with both. So what the benchmark measures can't drift from what users get, and the photo import's answer and spec stay as they are.

```
POST /api/photo-import              POST /api/benchmark/photo-import
  session + Origin check              benchmark key only
        \                                 /
         readPhotos(request, model) -> { answer, usage }
        /                                 \
  { content, title, artist }          { content, title, artist, usage }
```

Alternative: add the usage to `/api/photo-import` and let scripts use it. The script would need a copied session cookie and a faked `Origin`, which works around the endpoint's own guard against other sites.

### The model gives a reading

A `PhotoModel` returns `{ text, model, inputTokens, outputTokens, dollars }`. The Claude model fills them from the API's answer. `dollars` comes from list prices kept next to the model, by the model that answered, since a refusal falls back to another model. It is `null` for a model without a known price. The fake returns its model as `"fake"` and zero usage.

### The key

The endpoint reads `Authorization: Bearer <key>` and compares it with the secret `PHOTO_BENCHMARK_KEY`. Both are hashed with SHA-256 and the digests compared in constant time, so the comparison takes the same time whatever the key. A missing or empty secret refuses everything. A refusal is 401, the same for a wrong key and an unset one, so it doesn't tell which deployments have a key. Cookies are ignored, so the endpoint needs no `Origin` check: a form on another site can't send the header.

The secret goes under `secrets.required` in both environments, so `wrangler types` types it and a deploy without it fails loudly instead of the endpoint quietly refusing. Local dev doesn't need it, as with the Anthropic key. Alternative: an optional secret. Quieter, but untyped, and a forgotten key only shows when a run fails.

### Setting a key

`just benchmark-key [preview]` makes 32 random bytes as base64url, sets them with `wrangler secret put PHOTO_BENCHMARK_KEY` for production or `--env preview`, against `wrangler.jsonc`, and prints the key once for the owner's password manager. Running it again replaces the key. Secrets are set on the deployed Worker, not on a build, so `--env` should work here; this is checked while building.

## Risks / Trade-offs

- [A leaked key spends money] → Each environment's Anthropic key has a spending cap; running the recipe again replaces the key at once.
- [Setting the secret must come before the first deploy that requires it] → The tasks set both keys before merging.
- [Previews share one key] → Fine for one owner and CI; a key per preview isn't needed.
