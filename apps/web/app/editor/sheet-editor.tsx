import "./sheet-editor.css";

import {
  addChordAtCaret,
  type Anchor,
  changeChord,
  type Chord,
  chordsAt,
  chordsIn,
  createEditorState,
  docFromSheet,
  endEditing,
  findChord,
  getShownKey,
  type HandBack,
  handBackSheet,
  insertChord,
  keepAllChords,
  keepChosenChord,
  keyOf,
  type LabelBox,
  labelOf,
  moveActiveSection,
  redo,
  removeChord,
  type SectionToolbarState,
  selectChord,
  setKey,
  setSectionLabel,
  showKey,
  type ShownKey,
  transposeChords,
  tryAlternative,
  undo,
} from "chord-editor";
import {
  type ChordSheet,
  type ChordSymbol,
  type GuessedChord,
  type Key,
  type MarkedChord,
  sameKey,
  transposeChord,
  writeMarkedChord,
} from "chordsheet";
import type { Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { phone } from "../breakpoints";
import { usePresence } from "../ui/exit";
import { ChordInput } from "./chord-input";
import { SectionLabelField } from "./section-label-field";
import { SectionToolbar } from "./section-toolbar";

export interface SheetEditorHandle {
  handBack(): HandBack;
  // Moves every chord with `move` to the key `to`, in one step to undo, and
  // shows the sheet in its own key. A set key moves to `to` too. `move`
  // moves a chord's alternatives too.
  transpose(move: (chord: GuessedChord) => GuessedChord, to: Key): void;
  // Sets the sheet's key, without moving a chord, in one step to undo.
  setKey(key: Key): void;
  // Drops every chord's alternatives, in one step to undo.
  keepAll(): void;
  undo(): void;
  redo(): void;
}

// When the layout is compact: on a touch device, or in a phone-wide window,
// too narrow for the section toolbar beside the section. The toolbar then
// docks at the bottom.
const compact = `(pointer: coarse), ${phone}`;

type ChordTarget =
  | { kind: "new"; pos: number }
  | { kind: "edit"; id: string; chord: GuessedChord };

// The chord input while it is open: what it adds or edits, where it goes,
// and what it suggests from.
type OpenChordInput = ChordTarget & {
  left: number;
  top: number;
  docked: boolean;
  initial: string;
  sheetChords: ChordSymbol[];
  // Counts the openings, so each one starts the input afresh.
  opening: number;
};

// The label field of the section at `pos`, over its label.
interface LabelField {
  pos: number;
  left: number;
  top: number;
  height: number;
  initial: string;
}

// Edits a sheet, one active section at a time. The sheet is read once, when
// the editor is created; give the component a new key to load another one.
export function SheetEditor({
  sheet,
  onEditedChange,
  onChange,
  onChordsChange,
  sheetKey = null,
  shownKey = null,
  readOnly = false,
  ref,
}: {
  sheet: ChordSheet;
  // Called when the sheet starts or stops differing from the one loaded.
  onEditedChange?: (edited: boolean) => void;
  // Called after every change to the sheet.
  onChange?: () => void;
  // Called with every chord in order and the set key, once the editor is
  // ready and then whenever one changes.
  onChordsChange?: (chords: Chord[], key: Key | null) => void;
  // The sheet's key, for the chord input's suggestions.
  sheetKey?: Key | null;
  // The key the sheet is shown in, when it isn't `sheetKey`. The chords
  // show moved there, and the chord input takes them there.
  shownKey?: Key | null;
  // Shows the sheet without letting it change: no caret, no chord input, no
  // section toolbar, and no edits from the handle.
  readOnly?: boolean;
  ref?: Ref<SheetEditorHandle>;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);
  const labelFieldRef = useRef<LabelField | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const chordInputRef = useRef<OpenChordInput | null>(null);
  const openings = useRef(0);
  const sheetRef = useRef(sheet);
  const onEditedChangeRef = useRef(onEditedChange);
  const onChangeRef = useRef(onChange);
  const onChordsChangeRef = useRef(onChordsChange);
  const readOnlyRef = useRef(readOnly);
  const shown: ShownKey | null =
    sheetKey && shownKey ? { from: sheetKey, to: shownKey } : null;
  const shownRef = useRef(shown);
  const [chordInput, setChordInput] = useState<OpenChordInput | null>(null);
  const [toolbar, setToolbar] = useState<SectionToolbarState | null>(null);
  const [labelField, setLabelField] = useState<LabelField | null>(null);

  useEffect(() => {
    onEditedChangeRef.current = onEditedChange;
    onChangeRef.current = onChange;
    onChordsChangeRef.current = onChordsChange;
  });

  // The chords show in the shown key before the browser paints.
  useLayoutEffect(() => {
    shownRef.current = shown;
    showIn(shown);
  });

  // Tells the editor the shown key, when it changed.
  function showIn(next: ShownKey | null) {
    const view = viewRef.current;
    if (!view) return;
    const now = getShownKey(view.state);
    const same =
      now && next
        ? sameKey(now.from, next.from) && sameKey(now.to, next.to)
        : now === next;
    if (!same) run(showKey(next));
  }

  // A chord as shown, and a chord taken in the shown key as stored.
  function toShown<T extends MarkedChord>(chord: T): T {
    const at = shownRef.current;
    return at ? transposeChord(chord, at.from, at.to) : chord;
  }
  function fromShown<T extends MarkedChord>(chord: T): T {
    const at = shownRef.current;
    return at ? transposeChord(chord, at.to, at.from) : chord;
  }

  // Turning read-only on ends editing first, so the active section is
  // cleaned up and its toolbar goes away.
  useEffect(() => {
    if (readOnly === readOnlyRef.current) return;
    if (readOnly) {
      if (chordInputRef.current) showInput(null);
      if (labelFieldRef.current) showLabelField(null);
      run(endEditing);
    }
    readOnlyRef.current = readOnly;
    // Makes the view read `editable` again.
    viewRef.current?.setProps({});
  }, [readOnly]);

  useImperativeHandle(ref, () => ({
    handBack: () => {
      const view = viewRef.current;
      if (!view) throw new Error("The editor is not ready");
      return handBackSheet(view.state.doc);
    },
    transpose: (move, to) => {
      run(transposeChords(move, to));
    },
    setKey: (key) => {
      run(setKey(key));
    },
    keepAll: () => {
      run(keepAllChords());
    },
    undo: () => {
      run(undo);
    },
    redo: () => {
      run(redo);
    },
  }));

  function run(command: Command) {
    const view = viewRef.current;
    if (view) command(view.state, view.dispatch, view);
  }

  function showInput(next: OpenChordInput | null) {
    chordInputRef.current = next;
    // Render the input right away, so focusing it still counts as part of
    // the tap. Otherwise iOS doesn't open the keyboard.
    flushSync(() => {
      setChordInput(next);
    });
  }

  function openInput(
    target: ChordTarget,
    place: { left: number; top: number },
  ) {
    const view = viewRef.current;
    if (!view || readOnlyRef.current) return;
    keepLabel();
    openings.current++;
    const shownTarget: ChordTarget =
      target.kind === "edit"
        ? { ...target, chord: toShown(target.chord) }
        : target;
    showInput({
      ...shownTarget,
      ...place,
      docked: window.matchMedia(compact).matches,
      initial:
        shownTarget.kind === "edit" ? writeMarkedChord(shownTarget.chord) : "",
      sheetChords: chordsIn(view.state.doc).map(toShown),
      opening: openings.current,
    });
    run(selectChord(target.kind === "edit" ? target.id : null));
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }

  function closeInput() {
    showInput(null);
    run(selectChord(null));
    viewRef.current?.focus();
  }

  // Adds the chord, or changes the one being edited to it. Null adds
  // nothing, and removes a chord being edited. The chord being edited,
  // unchanged, stays as it is, with its alternatives.
  function commitInput(shownChord: MarkedChord | null) {
    const current = chordInputRef.current;
    if (
      current?.kind === "edit" &&
      shownChord &&
      writeMarkedChord(shownChord) === writeMarkedChord(current.chord)
    ) {
      closeInput();
      return;
    }
    const chord = shownChord && fromShown(shownChord);
    if (current?.kind === "new" && chord) run(insertChord(current.pos, chord));
    if (current?.kind === "edit") {
      run(chord ? changeChord(current.id, chord) : removeChord(current.id));
    }
    closeInput();
  }

  function showLabelField(next: LabelField | null) {
    labelFieldRef.current = next;
    // Rendered right away, so focusing the field still counts as part of
    // the tap, and iOS opens the keyboard.
    flushSync(() => {
      setLabelField(next);
    });
  }

  function openLabelField(next: LabelField) {
    if (readOnlyRef.current) return;
    if (chordInputRef.current) closeInput();
    showLabelField(next);
    labelInputRef.current?.focus();
    labelInputRef.current?.select();
  }

  // Closes the label field, keeping `label` if given, and gives the focus
  // back to the editor, where the caret still is.
  function closeLabelField(label?: string) {
    const current = labelFieldRef.current;
    if (!current) return;
    showLabelField(null);
    if (label !== undefined) run(setSectionLabel(current.pos, label));
    viewRef.current?.focus();
  }

  // Keeps what the label field holds, as a click elsewhere does.
  function keepLabel() {
    const input = labelInputRef.current;
    if (labelFieldRef.current && input) closeLabelField(input.value);
  }

  // An alternative of the chord being edited takes its place. The input
  // stays open on it, so the others can be tried too.
  function tryInput(index: number) {
    const view = viewRef.current;
    const current = chordInputRef.current;
    if (!view || current?.kind !== "edit") return;
    run(tryAlternative(current.id, index));
    const found = findChord(view.state.doc, current.id);
    if (!found) return;
    showInput({
      ...current,
      chord: toShown(found.chord),
      sheetChords: chordsIn(view.state.doc).map(toShown),
    });
  }

  // The chord being edited loses its alternatives, and the input closes.
  function keepInput() {
    const current = chordInputRef.current;
    if (current?.kind === "edit") run(keepChosenChord(current.id));
    closeInput();
  }

  function deleteChord() {
    const current = chordInputRef.current;
    if (current?.kind === "edit") run(removeChord(current.id));
    closeInput();
  }

  // The letter the open chord input adds to, or of the chord it edits, in
  // window coordinates.
  function letterBox() {
    const view = viewRef.current;
    const current = chordInputRef.current;
    if (!view || !current) return null;
    const pos =
      current.kind === "new"
        ? current.pos
        : findChord(view.state.doc, current.id)?.pos;
    return pos === undefined ? null : view.coordsAtPos(pos);
  }

  // The form is measured once drawn and moved left if it would stick out. A
  // form past the window's edge widens the page on phones, which moves the
  // docked toolbar.
  useLayoutEffect(() => {
    const form = formRef.current;
    const frame = frameRef.current;
    if (!form || !frame || !chordInput || chordInput.docked) return;
    const max = Math.max(0, frame.clientWidth - form.offsetWidth);
    form.style.left = `${String(Math.min(chordInput.left, max))}px`;
  }, [chordInput]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Below the letter the editor points to. Kept inside the editor's width
    // once the form is drawn.
    function placeBelow(anchor: Anchor) {
      const frame = frameRef.current?.getBoundingClientRect();
      if (!frame) return { left: 0, top: 0 };
      return {
        left: Math.max(0, anchor.left - frame.left),
        top: anchor.bottom - frame.top + 4,
      };
    }

    function editChord(id: string, anchor: Anchor) {
      const found = findChord(view.state.doc, id);
      if (!found) return;
      openInput({ kind: "edit", id, chord: found.chord }, placeBelow(anchor));
    }

    // Ctrl+K or Cmd+K edits the first chord on the letter after the caret,
    // or adds one if it has none.
    const onChordShortcut = (pos: number, anchor: Anchor) => {
      const [first] = chordsAt(view.state.doc, pos);
      if (first) editChord(first.id, anchor);
      else openInput({ kind: "new", pos }, placeBelow(anchor));
    };

    // Over the label or "Add label" the editor points to.
    function onLabelClick(pos: number, box: LabelBox) {
      const frame = frameRef.current?.getBoundingClientRect();
      const section = view.state.doc.nodeAt(pos);
      if (!frame || !section) return;
      openLabelField({
        pos,
        left: box.left - frame.left,
        top: box.top - frame.top,
        height: box.height,
        initial: labelOf(section) ?? "",
      });
    }

    const loaded = docFromSheet(sheetRef.current);
    let edited = false;
    // The chords and the key as last reported, to report only when they
    // change.
    let reported = "";
    function reportChords(doc: typeof loaded) {
      const chords = chordsIn(doc);
      const key = keyOf(doc);
      const now = JSON.stringify([chords, key]);
      if (now === reported) return;
      reported = now;
      onChordsChangeRef.current?.(chords, key);
    }
    const view = new EditorView(mount, {
      state: createEditorState(loaded, {
        toolbar: toolbarRef.current ?? undefined,
        // Rendered right away: the editor places the toolbar right after
        // this, and the old buttons must not show in the new place.
        onSectionToolbar: (next) => {
          flushSync(() => {
            setToolbar(next);
          });
        },
        compact,
        onChordShortcut,
        onChordClick: editChord,
        onLabelClick,
        // A screen reader reads a highlighted chord as "G, other chords
        // likely".
        alternativesNote: ", other chords likely",
        // A click below the lyrics adds a chord to the letter above it, and
        // so does "Add chord" in the toolbar, at the caret.
        onAddChord: (pos, anchor) => {
          openInput({ kind: "new", pos }, placeBelow(anchor));
        },
        // Dragging a chord cancels the chord input.
        onDragStart: () => {
          if (chordInputRef.current) closeInput();
        },
      }),
      editable: () => !readOnlyRef.current,
      dispatchTransaction: (tr) => {
        // A read-only sheet still takes selection changes, never edits.
        if (readOnlyRef.current && tr.docChanged) return;
        const state = view.state.apply(tr);
        view.updateState(state);
        if (!tr.docChanged) return;
        onChangeRef.current?.();
        reportChords(state.doc);
        // Undoing back to the loaded sheet counts as not edited.
        const now = !state.doc.eq(loaded);
        if (now === edited) return;
        edited = now;
        onEditedChangeRef.current?.(now);
      },
    });
    viewRef.current = view;
    showIn(shownRef.current);
    reportChords(view.state.doc);

    // A click outside the sheet ends editing. The chord input and the chord
    // labels are inside it. It waits for the click, not the press: clean-up
    // can shrink the sheet and move a button away from under the pointer.
    // The event's path is checked, not its target: the chord input's buttons
    // close it, so they are gone from the page by the time the click gets here.
    // Controls marked data-keeps-editing, such as the help, keep editing.
    function onClick(event: MouseEvent) {
      const frame = frameRef.current;
      const path = event.composedPath();
      if (frame && path.includes(frame)) return;
      if (
        path.some(
          (target) =>
            target instanceof Element &&
            target.hasAttribute("data-keeps-editing"),
        )
      ) {
        return;
      }
      if (chordInputRef.current) {
        showInput(null);
        run(selectChord(null));
      }
      // The field kept its text when it lost the focus to this click.
      endEditing(view.state, view.dispatch, view);
    }
    document.addEventListener("click", onClick);

    return () => {
      document.removeEventListener("click", onClick);
      view.destroy();
      viewRef.current = null;
    };
    // The editor is created once. Its handlers only read refs.
  }, []);

  // A chord input that closed stays while its exit plays.
  const { shown: shownInput, closing: inputClosing } = usePresence(
    chordInput,
    formRef,
  );

  return (
    <div
      className="sheet-editor"
      ref={frameRef}
      data-editing-label={labelField ? "" : undefined}
      data-read-only={readOnly ? "" : undefined}
    >
      <div className="chord-editor" ref={mountRef} data-testid="editor" />
      <SectionToolbar
        ref={toolbarRef}
        state={readOnly ? null : toolbar}
        onAddChord={() => {
          if (viewRef.current) addChordAtCaret(viewRef.current);
        }}
        onMove={(direction) => {
          if (viewRef.current) moveActiveSection(viewRef.current, direction);
        }}
      />
      {labelField && (
        <SectionLabelField
          ref={labelInputRef}
          left={labelField.left}
          top={labelField.top}
          height={labelField.height}
          initial={labelField.initial}
          onKeep={closeLabelField}
          onCancel={() => {
            closeLabelField();
          }}
        />
      )}
      {shownInput && (
        <ChordInput
          // The same key while it slides out, so it keeps its text.
          key={shownInput.opening}
          inputRef={inputRef}
          formRef={formRef}
          left={shownInput.left}
          top={shownInput.top}
          docked={shownInput.docked}
          closing={inputClosing}
          initial={shownInput.initial}
          editing={shownInput.kind === "edit" ? shownInput.chord : null}
          sheetChords={shownInput.sheetChords}
          sheetKey={shownKey ?? sheetKey}
          letterBox={letterBox}
          onCommit={commitInput}
          onTry={tryInput}
          onKeep={keepInput}
          onRemove={deleteChord}
          onCancel={closeInput}
        />
      )}
    </div>
  );
}
