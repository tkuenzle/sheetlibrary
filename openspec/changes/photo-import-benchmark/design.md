# Design

## Context

The test set (#191) holds, per song, `expected.json` (the sheet envelope) and `photos/01.jpg …`. Today all 10 songs have one JPEG page. The app shrinks photos in the browser (`shrink.ts`, behind an `ImageTools` seam), and `claudePhotoModel` returns only the answer's text. Scripts in `apps/web/scripts/` load `chordsheet` through Vite's `runnerImport`, as `photo-test-set.ts` does.

## Goals / Non-Goals

**Non-Goals:**
- Running in CI.
- Partial credit for near misses, such as `G7` for `G`.
- Any setup other than the baseline in this change.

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

### One request for the app and the script

`claudePhotoModel` is split: one part builds and sends the request with a given model and effort and returns the text, the tokens and the model that answered. The app's `PhotoModel` wraps it with today's model and effort and keeps returning text. The script names setups such as `opus-5.5-low` in a small table, which #192 extends with a GPT entry. Cost is worked out from the tokens and list prices in that table, since the gateway keeps no logs. The model that answered is recorded, because a refusal falls back to another model.

### Shrinking in Node

`sharp` gives `ImageTools` for Node: it turns the photo upright from its orientation tag, resizes and encodes a JPEG. The script calls the app's `shrinkPhoto` with them, so the size and quality come from the same constants. The two JPEG encoders differ by a few pixels, which shouldn't change what a model reads.

Alternative: run the browser tools in Playwright's Chromium. Same encoder as Chrome, but slower and more moving parts, and Safari users get a different encoder anyway.

### What a run writes

```
sheetlibrary-dataset/runs/<date>-<setup>/
  setup.json            model, effort, photo variant, prompt hash, costs table
  <sheet id>/
    answer-1.txt …      raw answers
    result.json         scores, points lost by kind, tokens, cost, seconds
```

The script can score a saved run again without calling the model, so a change to the costs doesn't need new answers. It prints the summary as a Markdown table for `docs/photo-benchmark.md`.

A reading that fails, such as a refusal or a cut-off answer, is kept in `result.json` with its error and left out of the scores. The summary says how many failed, and for which songs.

### Credentials

The script reads the gateway URL, a gateway token of its own and an Anthropic API key of its own, with a spending cap, from `PHOTO_BENCHMARK_GATEWAY_URL`, `PHOTO_BENCHMARK_GATEWAY_TOKEN` and `PHOTO_BENCHMARK_ANTHROPIC_KEY` on the Mac. Names of its own keep it from picking up another `ANTHROPIC_API_KEY` by accident. The gateway keeps no logs, so the photos aren't stored there either.

## Risks / Trade-offs

- [The prompt was tuned on the spike's songs, and the set is small] → Report each song as well as the mean, and add new songs over time.
- [Three runs may still hide noise] → The range per song shows how much answers vary. Run more where two setups are close.
- [A badly broken answer aligns poorly] → Its score falls to near 0 either way; the raw answer is kept for a look.
- [The expected sheet holds the owner's own corrections, which the prompt may not ask for] → They show as lost points on every setup alike, so comparisons still hold.
