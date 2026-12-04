# Design

## Context

The test set (#191) holds, per song, `expected.json` (the sheet envelope) and `photos/01.jpg …`. Today all 10 songs have one JPEG page. The app shrinks photos in the browser (`shrink.ts`, behind an `ImageTools` seam) and sends them to `/api/photo-import`. `POST /api/benchmark/photo-import` (#196) reads photos through the same pipeline, takes only the deployment's benchmark key, and answers with the sheet and its usage: the model that answered, the tokens and the cost. Scripts in `apps/web/scripts/` load `chordsheet` through Vite's `runnerImport`, as `photo-test-set.ts` does.

## Goals / Non-Goals

**Non-Goals:**
- Running in CI.
- Partial credit for near misses, such as `G7` for `G`.
- Calling a model directly. A model or prompt is measured on a deployment that has it.

## Decisions

### Scoring by aligning the words

Both sheets are flattened into one stream of words, ignoring line and section breaks. The two streams are aligned with a word-level edit distance, on words without the punctuation around them. Every other comparison hangs off that alignment:

- **Words:** each substitution, insertion or deletion costs 1. An aligned pair that differs only in punctuation or case costs 0.25.
- **Chords:** each chord is anchored to a word and an offset in it. A chord on a line with only chords is anchored between the words around it, by its order there. An expected chord matches an answer chord of the same name at the aligned anchor. Unmatched ones are paired, if they can be, with the nearest unmatched chord of the same name in the same expected line, which costs 1. What is left costs 2 each.
- **Breaks:** a line or section break is the position of the word it follows. Breaks found in only one sheet cost 0.25 for a line and 1 for a section.
- **Labels:** each expected section is paired with the answer section holding most of its words; a different label costs 0.25. A label missing on either side counts as different.
- **Empty answer:** its cost is found by scoring an answer with nothing in it under the same rules, so the two sides of the score can't drift apart.

The scoring takes two chord sheets and the titles and knows nothing about models, so it is tested on its own with made-up and public-domain lines.

Alternative: character-level distance for words. Closer to typing effort, but the owner wants hit or miss.

### Reading through the benchmark endpoint

The script posts each song's shrunk photos to `<url>/api/benchmark/photo-import` with `Authorization: Bearer <key>`, and scores the sheet it gets back. So what it measures is the deployment as it runs, with its model, prompt and settings, and the script never has to follow changes to them. The URL is production unless `--url` names another deployment, such as a pull request's preview or local dev. The key comes from `PHOTO_BENCHMARK_KEY`, which must belong to that deployment.

Before a run, the script sends the endpoint a request with the key and no photos. The endpoint checks the key before it reads anything, so the right key gets "400 No photos" and a wrong one 401, and the model isn't called either way. A refused key stops the script before it writes a run. A 401 during a run, say after the key was replaced, stops the run and keeps what it wrote, since those readings were paid for.

Time is measured by the script, from sending the photos to the answer, which is what a user waits for, upload included. Cost is the endpoint's `usage.dollars`; when it is `null`, because a fallback model has no known price, the summary says the cost is unknown for those readings.

Alternative: call the model from the script, with the app's request code. Faster to try a change, but a copy of the pipeline that can drift from what users get, and it needs gateway credentials on the Mac.

### Shrinking in Node

`sharp` gives `ImageTools` for Node: it turns the photo upright from its orientation tag, resizes and encodes a JPEG. The script calls the app's `shrinkPhoto` with them, so the size and quality come from the same constants. The two JPEG encoders differ by a few pixels, which shouldn't change what a model reads.

Alternative: run the browser tools in Playwright's Chromium. Same encoder as Chrome, but slower and more moving parts, and Safari users get a different encoder anyway.

### What a run writes

```
sheetlibrary-dataset/runs/<date>-<deployment>[-<variant>]/
  run.json              the URL, photo variant, photo size, readings per song, costs table
  <sheet id>/
    sheet-1.json …      the sheets the endpoint returned
    result.json         per reading: score, points lost, model, tokens, dollars, seconds
```

`<deployment>` is `production` for sheetlibrary.com, `pr-<n>` for a pull request's preview, `local` for localhost, and the host name otherwise. The script can score a saved run again without calling the endpoint, from the saved sheets, so a change to the costs doesn't need new answers. It prints the summary as a Markdown table for `docs/photo-benchmark.md`.

A reading that fails, such as a refusal, a 401 or a cut-off answer, is kept in `result.json` with its error and left out of the scores. The summary says how many failed, and for which songs.

## Risks / Trade-offs

- [The prompt was tuned on the spike's songs, and the set is small] → Report each song as well as the mean, and add new songs over time.
- [Three runs may still hide noise] → The range per song shows how much answers vary. Run more where two deployments are close.
- [A badly broken answer aligns poorly] → Its score falls to near 0 either way; the raw answer is kept for a look.
- [The expected sheet holds the owner's own corrections, which the prompt may not ask for] → They show as lost points on every deployment alike, so comparisons still hold.
- [A run doesn't record which code the deployment ran] → The run's date and URL say where to look; a pull request's preview names its PR.
