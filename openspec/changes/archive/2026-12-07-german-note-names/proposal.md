# Proposal

## Why

German songbooks write `H` for B, `B` for B♭, and add `-is` and `-es` for sharp and flat: `Fis`, `Es`, `As`. Some write minor chords in lowercase: `a`, `fis7`. The photo prompt says to copy each chord as printed, and the reader only knows English names. So `H` and `Fis` are dropped without a word, and `B` and `a` come in as the wrong chord (B and A major). Closes #127.

## What Changes

- The photo prompt asks for chords in English note names. On a page that uses German names, it asks the model to translate them: `H` to `B`, `B` to `Bb`, `-is` to `#`, `-es` and `-s` to `b`, and a lowercase chord to a minor chord. A lowercase bass is only a note: `a/e` is `Am/E`.
- The reader does not change. A German name the model leaves in its answer is still dropped.
- Typed chords, the Ultimate Guitar import and the chord suggestions do not change. German names in typed chords belong with #26.
- The private test set has a song with German names. A benchmark run measures the new prompt against the baseline.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `photo-answer-format`: the prompt asks for English note names and translates German ones.

## Impact

- `packages/chordsheet/src/photo-answer-prompt.ts`: the chord rules.
- `packages/chordsheet/src/photo-answer-prompt.test.ts`: the new examples.
- `docs/photo-benchmark.md`: a run with the new prompt.

## Open Questions

- A page in German notation that prints only `B` and no other German name gives the model little to go on. Should the prompt point it to the key signature and the language of the book?
