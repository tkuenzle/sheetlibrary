import {
  type GuessedChord,
  hasAlternatives,
  type Key,
  keepChord,
  type MarkedChord,
  pickAlternative,
  sameKey,
} from "chordsheet";
import type { Node } from "prosemirror-model";
import {
  type Command,
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from "prosemirror-state";

import {
  type Chord,
  chordMark,
  chordsOn,
  keyOf,
  newChordId,
  schema,
  withoutId,
} from "./schema";
import { setShownKey } from "./shown-key";

const deletedMeta = "chordsDeleted";

// Marks chords as deleted on purpose, so they are not rescued.
export function allowChordDeletion(tr: Transaction, ids: string[]) {
  tr.setMeta(deletedMeta, [...deletedOnPurpose(tr), ...ids]);
}

export function deletedOnPurpose(tr: Transaction): string[] {
  return (tr.getMeta(deletedMeta) as string[] | undefined) ?? [];
}

// The chords on the letter right after `pos`.
export function chordsAt(doc: Node, pos: number): Chord[] {
  const $pos = doc.resolve(pos);
  return pos < $pos.end() ? chordsOn(doc.nodeAt(pos)) : [];
}

// Sets the chords on the letter right after `pos`. At the end of a line,
// a trailing space is added for them to sit on.
export function setChords(tr: Transaction, pos: number, chords: Chord[]) {
  const $pos = tr.doc.resolve(pos);
  if (pos === $pos.end()) {
    if (chords.length === 0) return;
    tr.insertText(" ", pos);
  }
  tr.removeMark(pos, pos + 1, schema.marks.chord);
  if (chords.length > 0) tr.addMark(pos, pos + 1, chordMark(chords));
}

export function findChord(doc: Node, id: string) {
  let found: { pos: number; chord: Chord; chords: Chord[] } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    const chords = chordsOn(node);
    const chord = chords.find((c) => c.id === id);
    if (chord) found = { pos, chord, chords };
    return true;
  });
  return found as { pos: number; chord: Chord; chords: Chord[] } | null;
}

// Adds a chord to the letter right after `pos`, after any chords on it.
// The caret stays where it was.
export function insertChord(pos: number, chord: MarkedChord): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    const chords = chordsAt(state.doc, pos);
    setChords(tr, pos, [...chords, { id: newChordId(), ...chord }]);
    keepSelection(tr, state);
    dispatch?.(tr);
    return true;
  };
}

// Replaces a chord's parts, so a suffix, bass or mark it no longer has goes.
export function changeChord(id: string, chord: MarkedChord): Command {
  return (state, dispatch) => {
    const found = findChord(state.doc, id);
    if (!found) return false;
    const chords = found.chords.map((c) =>
      c.id === id ? { id, ...chord } : c,
    );
    const tr = state.tr;
    setChords(tr, found.pos, chords);
    dispatch?.(tr);
    return true;
  };
}

// Puts the chord's alternative at `index` in the chord's place, and the chord
// among its alternatives, so it can be tried back. One step to undo.
export function tryAlternative(id: string, index: number): Command {
  return (state, dispatch) => {
    const found = findChord(state.doc, id);
    if (!found?.chord.alternatives?.[index]) return false;
    const tr = state.tr;
    setChords(
      tr,
      found.pos,
      found.chords.map((c) => (c.id === id ? pickAlternative(c, index) : c)),
    );
    dispatch?.(tr);
    return true;
  };
}

// Keeps the chord as it is and drops its alternatives. One step to undo.
export function keepChosenChord(id: string): Command {
  return (state, dispatch) => {
    const found = findChord(state.doc, id);
    if (!found || !hasAlternatives(found.chord)) return false;
    const tr = state.tr;
    setChords(
      tr,
      found.pos,
      found.chords.map((c) => (c.id === id ? keepChord(c) : c)),
    );
    dispatch?.(tr);
    return true;
  };
}

// Drops the alternatives of every chord, in one step to undo. The caret
// stays where it was.
export function keepAllChords(): Command {
  return (state, dispatch) => {
    const tr = replaceChords(state, keepChord);
    if (tr) dispatch?.(tr);
    return true;
  };
}

// The chords that have alternatives, in order.
export function chordsToCheck(doc: Node): Chord[] {
  return chordsIn(doc).filter(hasAlternatives);
}

export function removeChord(id: string): Command {
  return (state, dispatch) => {
    const found = findChord(state.doc, id);
    if (!found) return false;
    const tr = state.tr;
    setChords(
      tr,
      found.pos,
      found.chords.filter((c) => c.id !== id),
    );
    allowChordDeletion(tr, [id]);
    dispatch?.(tr.setMeta(selectedKey, { id: null }));
    return true;
  };
}

// Every chord in the document, in order.
export function chordsIn(doc: Node): Chord[] {
  const chords: Chord[] = [];
  doc.descendants((node) => {
    chords.push(...chordsOn(node));
    return true;
  });
  return chords;
}

// Replaces every chord in the document with what `change` makes of it, in
// one step to undo. Ids stay, and so does the caret.
function replaceChords(
  state: EditorState,
  change: (chord: Chord) => GuessedChord,
): Transaction | null {
  const tr = state.tr;
  state.doc.descendants((node, pos) => {
    const chords = chordsOn(node);
    if (chords.length === 0) return true;
    const next = chords.map((chord) => ({
      id: chord.id,
      ...withoutId(change(chord)),
    }));
    if (next.some((chord, i) => !sameChord(chord, chords[i]))) {
      setChords(tr, pos, next);
    }
    return true;
  });
  if (!tr.docChanged) return null;
  keepSelection(tr, state);
  return tr;
}

// Alternatives count too: a respelling can change them and not the chord.
function sameChord(a: Chord, b: Chord | undefined): boolean {
  return (
    !!b &&
    a.root === b.root &&
    a.suffix === b.suffix &&
    a.bass === b.bass &&
    a.mark === b.mark &&
    a.likelihood === b.likelihood &&
    JSON.stringify(a.alternatives) === JSON.stringify(b.alternatives)
  );
}

// Moves every chord with `move` to the key `to`, and shows the sheet in its
// own key again. A set key moves to `to` in the same step, so it stays true.
// Showing the key in the same step means the moved chords are never shown
// moved again.
export function transposeChords(
  move: (chord: GuessedChord) => GuessedChord,
  to: Key,
): Command {
  return (state, dispatch) => {
    const tr =
      replaceChords(state, (chord) => move(withoutId(chord))) ?? state.tr;
    const key = keyOf(state.doc);
    if (key && !sameKey(key, to)) tr.setDocAttribute("key", to);
    if (tr.docChanged) dispatch?.(setShownKey(tr, null));
    return true;
  };
}

// Sets the sheet's key, in one step. No chord moves.
export function setKey(key: Key): Command {
  return (state, dispatch) => {
    const current = keyOf(state.doc);
    if (current && sameKey(current, key)) return true;
    dispatch?.(state.tr.setDocAttribute("key", key));
    return true;
  };
}

// Moves a chord to the letter right after `pos`, at `index` among the chords
// on it, or after them. On its own letter, `index` counts the other chords.
// The caret stays where it was. Moving a chord to where it is changes nothing.
export function moveChord(id: string, pos: number, index?: number): Command {
  return (state, dispatch) => {
    const found = findChord(state.doc, id);
    if (!found) return false;
    const others = found.chords.filter((c) => c.id !== id);
    const from = found.chords.indexOf(found.chord);
    if (
      pos === found.pos &&
      Math.min(index ?? others.length, others.length) === from
    ) {
      return true;
    }
    const tr = state.tr;
    setChords(tr, found.pos, others);
    const target = tr.mapping.map(pos);
    const chords = chordsAt(tr.doc, target);
    const at = Math.min(index ?? chords.length, chords.length);
    setChords(tr, target, chords.toSpliced(at, 0, found.chord));
    keepSelection(tr, state);
    dispatch?.(tr);
    return true;
  };
}

// Keeps the selection before a trailing space that `setChords` added, which
// would otherwise push a caret at the end of the line past it.
function keepSelection(tr: Transaction, state: EditorState) {
  const { anchor, head } = state.selection;
  tr.setSelection(
    TextSelection.create(
      tr.doc,
      tr.mapping.map(anchor, -1),
      tr.mapping.map(head, -1),
    ),
  );
}

const selectedKey = new PluginKey<string | null>("selected-chord");

interface SelectedMeta {
  id: string | null;
}

// The chord being edited, highlighted in the chord layer.
export function selectedChord() {
  return new Plugin<string | null>({
    key: selectedKey,
    state: {
      init: () => null,
      apply: (tr, value) => {
        const meta = tr.getMeta(selectedKey) as SelectedMeta | undefined;
        return meta ? meta.id : value;
      },
    },
  });
}

export function getSelectedChord(state: EditorState) {
  return selectedKey.getState(state) ?? null;
}

export function selectChord(id: string | null): Command {
  return (state, dispatch) => {
    dispatch?.(state.tr.setMeta(selectedKey, { id }));
    return true;
  };
}
