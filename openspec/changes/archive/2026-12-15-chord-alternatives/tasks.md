# Tasks

## 1. The sheet model

- [x] 1.1 In `packages/chordsheet`, add `likelihood` and `alternatives` to the stored chord type, and check them in `check.ts` as the spec says. Verify with tests for the spec's valid and invalid scenarios
- [x] 1.2 Add `pickAlternative(chord, index)` and `keepChord(chord)` as pure functions and export them. Verify with tests: picking C on G keeps the mark and puts G with its likelihood in the alternatives, picking G again gives the first chord back, and keeping drops both fields
- [x] 1.3 Make `transposeChord` move each alternative's root and bass, and keep the likelihoods. Verify with the spec's scenario "Alternatives move too", and that `sheetChords` and `guessKey` ignore alternatives. Run `pnpm --filter chordsheet test`

## 2. The editor package

- [x] 2.1 Keep `likelihood` and `alternatives` wherever `symbolOf` drops the id: in the adapter, `replaceChords` and `transposeChords`. Verify with an adapter round-trip test of a sheet with alternatives, and tests that rescuing, dragging and transposing a chord keep them
- [x] 2.2 Add the commands `tryAlternative(id, index)`, `keepChosenChord(id)` and `keepAllChords()`, each one transaction. Verify with tests that each is one step to undo, and that `changeChord` still drops alternatives
- [x] 2.3 In the chord layer, give a label with alternatives a class for the tint and a name that adds ", other chords likely". Document the class in the hooks list in `style.css`. Verify with a test on the label's class and name

## 3. The app

- [x] 3.1 Add the tokens `--check` and `--on-check` to `tokens.css` for light and dark. Style the tinted label, under the selected pill, with a dotted underline in forced colours. Verify in the browser in light, dark and forced colours
- [x] 3.2 In the chord input, show "Likely here" for a chord with alternatives: the chord and its alternatives, the chord marked as chosen, the most likely first, with whole percentages, in the shown key, in the same listbox before the suggestions. A pick swaps the chord and keeps the input open; add "Keep C". Verify with `chord-input` tests for the spec's scenarios "Opening a highlighted chord", "Trying C", "Back to the first guess", "Mark kept" and "Keeping C"
- [x] 3.3 On the sheet page, show the note with the number of chords to check and "Keep all", after the "How to edit" note, and disable "Keep all" while the page is read-only. Verify with tests for "Seven chords to check", "Keeping all" and "The last one kept"
- [x] 3.4 Check that the play view and print show no tint and no alternatives. Verify with a play view test on a sheet with alternatives
- [x] 3.5 Add the note, "Likely here", "Keep C", "Keep all" and the label's spoken name to `docs/ui-text.md`. Verify the words in the app match it
- [x] 3.6 Add an end-to-end test in `sheet.spec.ts`, where sheets are saved: save a sheet with alternatives, open it in edit mode, try an alternative, keep it, and undo. Verify it passes locally
- [x] 3.7 In the chord input's preview, say "Changes G to Am and drops the other chords" when typing a different chord over a chord with alternatives. Add it to `docs/ui-text.md`. Verify with `chord-input` tests for "Typing Am over a highlighted G", and with the end-to-end test for "Done after typing"

## 4. Checks

- [x] 4.1 With the `browser-check` skill, try a sheet with alternatives on a phone and a desktop width, transposed and with a capo. Verify the row shows chords in the shown key and the stored sheet stays in the song key
- [x] 4.2 Verify `just check` passes

## Workflow follow-up

- Archive the change once the PR is merged.
