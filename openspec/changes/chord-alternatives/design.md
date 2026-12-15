# Design

## Context

A stored chord is a `MarkedChord` plus `at`. In the editor, the chords on a letter are one ProseMirror mark that holds a list of chords with ids. The editor shows chords in the shown key and stores them in the song key, through `transposeChord`. `symbolOf` strips a chord down to its root, suffix, bass and mark. The adapter, `replaceChords` and `transposeChords` all use it, so today any extra field on a chord is lost on the way through the editor.

## Decisions

### Alternatives sit on the chord, with the chord's own likelihood

A chord gets two optional fields: `likelihood`, and `alternatives`, a list of `{ root, suffix?, bass?, likelihood }`. Both are present, or both are left out. The alternatives move with the chord's letter, and survive rescue, dragging and piles, with no anchoring.

- **A separate list next to the sheet**, keyed by section, line and position. Not chosen: every edit to the lyrics would have to move it.
- **A list of guesses with the shown one marked by index.** Not chosen: every reader of a chord would have to look up which guess is shown, and the chord's root and suffix would no longer be plain fields.

The chord keeps its own likelihood, so the row can show it with its percentage, before and after a swap. Alternatives carry no mark: the held or optional mark belongs to the spot, so it stays with whichever chord is shown.

### Having alternatives is the highlight

No separate flag. A chord is highlighted while it has alternatives, and Keep drops them. Audio import (#94) decides which chords are unsure, and stores alternatives only on those. The threshold stays with the import, where it can be tuned without touching the editor.

### Swapping, as plain functions in `chordsheet`

`pickAlternative(chord, index)` returns the chord with that alternative's root, suffix and bass and its likelihood, the same mark, and the old chord, with its likelihood, put into the alternatives in place of the one picked. `keepChord(chord)` returns the chord without `likelihood` and `alternatives`. The row sorts by likelihood when it shows them, so the stored order doesn't matter. Both are pure and tested in `chordsheet`.

In `chord-editor`, `tryAlternative(id, index)`, `keepChosenChord(id)` and `keepAllChords()` are commands, each one transaction, so each is one step to undo. `changeChord` keeps replacing the chord with what was typed, without alternatives. That matches the proposal's default for a typed chord.

### `symbolOf` stops stripping alternatives

Every place that uses `symbolOf` to drop the id must keep `likelihood` and `alternatives`. The adapter writes them back to the stored chord, and `transposeChords` moves them. Where the code only wants the chord's parts, such as for suggestions and the key guess, it keeps using `writeChord` on the root, suffix and bass, so alternatives don't count as chords of the sheet.

`transposeChord` moves each alternative's root and bass as it moves the chord's. Then the editor's shown key, the key panel's moves, the capo and the play view all handle alternatives with no changes of their own.

### The row in the chord input

The row "Likely here" holds the chord on the letter and its alternatives, the most likely first, with the chord on the letter marked as chosen. A pick only moves the mark: every chord keeps its likelihood, so the order stays, and equal likelihoods go by name. A first version showed only the alternatives, so a pick put the chord it replaced in the spot just tapped, which looked as if the tap hadn't worked. The row goes above "Suggested", in the same listbox, so the arrow keys move through it first and focus stays in the field. That matters on a phone, where the keyboard must stay open. Each chord is an option named like "C, 31%", and "G, 52%, chosen" for the one on the letter. After a pick, the input stays open, with its field set to the picked chord and the suggestions hidden again, as when a chord is first opened. Cancel closes the input; picks already made stay, and undo takes them back.

### Typing, Done and the suggestions

Typing a chord and pressing Done replaces the chord, and drops its alternatives, through `changeChord`: the chord is then the person's own. The preview line warns first, as "Changes G to Am and drops the other chords", so no dialog is needed, and undo brings them back. Done without a change keeps the alternatives: only Keep drops them. The app compares the field's text with the chord shown, in the shown key, so Done right after opening, or after a pick, only closes the input. The "Suggested" row stays hidden when a highlighted chord opens, until the person types, as for any chord.

### The tint

New tokens `--check` and `--on-check`, warm amber, with light and dark values, so the tint differs from the green accent in hue and lightness. The selected chord's green pill wins over the tint. In forced colours, where backgrounds disappear, a tinted label gets a dotted underline. A screen reader reads the label with ", other chords likely". Wording follows `docs/ui-text.md`, which the change updates.

### The note and "Keep all" live in the app

The sheet page counts chords with alternatives in the editor's state after each change. The count shows in the note above the sheet. "Keep all" runs `keepAllChords()`. If the "How to edit" note shows too, it comes first. While the page is read-only, after a change in another tab, "Keep all" is disabled.

## Risks / Trade-offs

- [A future editor path forgets the new fields and drops alternatives without a word] → An adapter round-trip test with alternatives, and a test that moving, rescuing and transposing keep them.
- [Nothing makes alternatives before #94] → Unit tests use made-up sheets. For a look in the browser, a sheet with alternatives can be saved to a preview through the sheet API.
- [Alternatives make sheets bigger] → Only unsure chords carry them, two or so each. The 256 KB limit on a sheet stays.
