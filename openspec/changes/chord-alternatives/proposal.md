# Proposal

## Why

Audio import (#94) gets about 1 in 6 chords wrong, but the right chord is among its top 3 guesses 95% of the time. If the sheet keeps those guesses where the import is unsure, the editor can offer them, and most wrong chords become a tap or two to fix. This change builds that part, so #94 only has to fill it in. Closes #207.

## What Changes

- A chord can carry alternatives: other chords that are likely at that spot, each with how likely it is, and how likely the chord itself is. Only chords the import is unsure of get them. Content stays at version 1.
- Moving a sheet to another key moves the alternatives with their chord.
- The editor highlights a chord that has alternatives with a warm tint.
- Opening a highlighted chord shows "Likely here" in the chord input: the chord and its alternatives, most likely first, with how likely each is, and the chord on the letter marked. Picking one swaps it in on the sheet and moves the mark, and keeps the input open, so the person can try each one, back and forth. The row doesn't reorder.
- Typing another chord over a highlighted one drops its alternatives, and the chord input's preview says so before Done: "Changes G to Am and drops the other chords".
- "Keep C" in the chord input keeps the chord shown and drops its alternatives, and with them the highlight.
- In edit mode, a note above the sheet says how many chords are highlighted, with "Keep all", which drops every chord's alternatives as one step to undo. The note goes away when none are left.
- The play view, print and the library don't show alternatives.
- Nothing creates alternatives yet. #94 will, and it decides which chords are unsure.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chord-sheet-model`: a chord may hold alternatives with their likelihood, and checking a sheet covers them.
- `transposition`: moving chords to a key moves their alternatives too.
- `chord-editor`: highlighted chords, the "Likely here" row, trying an alternative, and "Keep".
- `sheet-page`: the note with the number of highlighted chords and "Keep all".
- `play-page`: the play view and print show no alternatives.

## Impact

- `packages/chordsheet`: the chord type, the sheet check, and `transposeChord`.
- `packages/chord-editor`: the adapter and the chord type carry alternatives; the chord layer highlights them; commands to pick one and to keep.
- `apps/web/app/editor`: the chord input's new row and "Keep" button, the note and "Keep all", and the tint's colour tokens for light, dark and forced colours.
- `docs/ui-text.md`: the new words.
- The design canvas's page "Chord alternatives" shows the look.

## Open Questions

- Should the row show likelihoods as percentages, as on the canvas, or in words, or not at all?
