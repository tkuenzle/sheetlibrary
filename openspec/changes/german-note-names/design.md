# Design

## Decisions

### Fix it in the prompt only

Only the model can tell that a `B` means B♭, because it sees the whole page. So the prompt has to change in any case. The question was what else to change.

- **A safety net in the photo reader**, which would read `H`, `Fis`, `Es` and lowercase-as-minor when the model leaves them in. Not chosen: it adds rules the prompt already covers, and it can't fix `B` or a lowercase `b`.
- **German names in `readChord`**, for photos and typed chords alike. Not chosen: it doesn't fix `B` either. It also loosens the Ultimate Guitar import, which takes a line as chords when every word reads as one (`his`, `as`, `es` would). The editor would show `B7` for a typed `H7`. This belongs with #26, where chords can also be shown in German.

### The examples stay checked

The prompt's test checks only its examples in square brackets. The German examples are written as a translation, such as `H7` to `B7`, without brackets. The test also checks that each translation it lists reads as the chord the prompt says.

## Risks / Trade-offs

- [The model misses a German name] → The chord is dropped, or comes in as B or as a major chord, as today. The benchmark's German song shows how often this happens.
