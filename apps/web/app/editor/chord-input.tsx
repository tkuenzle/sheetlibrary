import "./chord-input.css";

import { Dock } from "chord-editor";
import {
  type Alternative,
  type ChordSymbol,
  type GuessedChord,
  hasAlternatives,
  type Key,
  type MarkedChord,
  pickAlternative,
  readMarkedChord,
  type Suggestion,
  suggestChords,
  typedMark,
  writeChord,
  writeMarkedChord,
} from "chordsheet";
import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../ui/button";
import { Note } from "../ui/note";
import { Popover } from "../ui/popover";

// The chord input: a field for a chord, a preview of what it reads as, the
// chord with its alternatives, if it has any, and one row of suggestions.
// Below the chord's letter, or docked at the bottom of the visible area,
// above the keyboard. Give it a new key each time it opens, so it starts
// from `initial`. The caller focuses the field.
export function ChordInput({
  inputRef,
  formRef,
  left,
  top,
  docked,
  closing,
  initial,
  editing,
  sheetChords,
  sheetKey,
  letterBox,
  onCommit,
  onTry,
  onKeep,
  onRemove,
  onCancel,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  formRef: RefObject<HTMLFormElement | null>;
  // Where the form goes when it isn't docked, in the editor's frame.
  left: number;
  top: number;
  docked: boolean;
  // Closed, and playing its exit. It takes no input.
  closing: boolean;
  initial: string;
  // The chord being edited, or null for a new one.
  editing: GuessedChord | null;
  sheetChords: ChordSymbol[];
  sheetKey: Key | null;
  // The letter the chord goes on, in window coordinates, to keep it above
  // the docked form.
  letterBox: () => { top: number; bottom: number } | null;
  // Done or a picked suggestion: the chord, or null to remove the one being
  // edited.
  onCommit: (chord: MarkedChord | null) => void;
  // An alternative of the chord being edited was picked: its index in the
  // chord's alternatives.
  onTry: (index: number) => void;
  // Keep was pressed: the chord being edited loses its alternatives.
  onKeep: () => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  // Done was pressed on text that isn't a chord. Cleared when the text
  // changes.
  const [notChord, setNotChord] = useState(false);
  // The option chosen with the arrow keys, as an index into `options`.
  const [chosen, setChosen] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const noteId = useId();
  // While editing, the suggestions show once the text changes, so they
  // don't all narrow to the chord being edited.
  const [typed, setTyped] = useState(editing === null);
  const shown = suggestChords(typed ? text : "", sheetChords, sheetKey);
  const guesses = likelyHere(editing);
  // The guesses come first, so the arrow keys reach them first.
  const options: Option[] = [
    ...guesses.map((guess) => ({ kind: "guess" as const, guess })),
    ...shown.map((suggestion) => ({
      kind: "suggestion" as const,
      suggestion,
    })),
  ];
  const chosenOption = options[chosen];
  const chord = readMarkedChord(text);
  // Read when the visible area changes, not when the form opens.
  const letterBoxRef = useRef(letterBox);
  useEffect(() => {
    letterBoxRef.current = letterBox;
  });

  // The option chosen with the arrow keys scrolls into view, where the row
  // scrolls.
  useEffect(() => {
    const items = listRef.current?.querySelectorAll('[role="option"]');
    items?.[chosen]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }, [chosen]);

  // Docked, the form stays above the keyboard, the page gets room for it
  // after its content, and the letter is kept above it.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!docked || !form) return;
    const root = document.documentElement;
    const keepLetter = () => {
      const box = letterBoxRef.current();
      // The chords sit about a line above the letter.
      if (box) dock.keepAbove({ ...box, top: 2 * box.top - box.bottom });
    };
    const dock: Dock = new Dock(form, {
      docked: () => true,
      place: () => {
        dock.lift();
      },
      onResize: () => {
        dock.moved();
        keepLetter();
      },
    });
    dock.lift();
    root.style.setProperty(
      "--chord-input-height",
      `${String(form.offsetHeight)}px`,
    );
    keepLetter();
    return () => {
      dock.destroy();
      root.style.removeProperty("--chord-input-height");
    };
  }, [docked, formRef]);

  function pick(suggestion: ChordSymbol) {
    const mark = typedMark(text);
    onCommit(mark ? { ...suggestion, mark } : suggestion);
  }

  // The alternative takes the chord's place, and the input stays open on
  // it, as when it was first opened.
  function tryAlternative(index: number) {
    if (!editing) return;
    const written = writeMarkedChord(pickAlternative(editing, index));
    const input = inputRef.current;
    if (input) input.value = written;
    setText(written);
    setTyped(false);
    setChosen(-1);
    setNotChord(false);
    onTry(index);
    input?.select();
  }

  function choose(option: Option) {
    if (option.kind === "suggestion") pick(option.suggestion.chord);
    // The chord shown is already on the letter.
    else if (option.guess.index !== null) tryAlternative(option.guess.index);
  }

  function optionId(index: number) {
    return `${listId}-${String(index)}`;
  }

  function done() {
    // Empty text adds nothing, and removes a chord being edited.
    if (text.trim() && !chord) {
      setNotChord(true);
      inputRef.current?.focus();
      return;
    }
    onCommit(chord);
  }

  let preview = null;
  if (chord) {
    const written = writeMarkedChord(chord);
    if (!editing) {
      preview = (
        <>
          Adds <b>{written}</b>
        </>
      );
    } else if (written !== writeMarkedChord(editing)) {
      preview = (
        <>
          Changes {writeMarkedChord(editing)} to <b>{written}</b>
          {/* Done drops the alternatives: the chord is then the person's. */}
          {hasAlternatives(editing) && " and drops the other chords"}
        </>
      );
    }
  }

  return (
    <form
      ref={formRef}
      className="chord-input"
      data-docked={docked ? "" : undefined}
      data-closing={closing ? "" : undefined}
      inert={closing}
      style={docked ? undefined : { left, top }}
      onSubmit={(event) => {
        event.preventDefault();
        done();
      }}
    >
      <Popover
        className="chord-input-panel"
        // Keeps the focus in the field when a button or a suggestion is
        // pressed. On a phone, the field losing it would close the keyboard,
        // and the page would jump when Done shows the note and focuses it
        // again.
        onMouseDown={(event) => {
          if (event.target !== inputRef.current) event.preventDefault();
        }}
      >
        <div className="chord-input-field">
          <input
            ref={inputRef}
            defaultValue={initial}
            aria-label="Chord"
            placeholder="Type a chord"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={chosenOption ? optionId(chosen) : undefined}
            aria-invalid={notChord || undefined}
            aria-describedby={notChord ? noteId : undefined}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            onChange={(event) => {
              setText(event.target.value);
              setTyped(true);
              setChosen(-1);
              setNotChord(false);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                // Past either end, nothing is chosen, then it wraps around.
                const next = chosen + (event.key === "ArrowDown" ? 1 : -1);
                if (next < -1) setChosen(options.length - 1);
                else setChosen(next < options.length ? next : -1);
              } else if (event.key === "Enter" && chosenOption) {
                event.preventDefault();
                choose(chosenOption);
              } else if (event.key === "Escape") {
                event.preventDefault();
                onCancel();
              }
            }}
          />
          <Button type="submit" size="small">
            Done
          </Button>
        </div>
        <p className="chord-input-preview" aria-live="polite">
          {preview}
        </p>
        <div
          ref={listRef}
          id={listId}
          className="chord-input-options"
          role="listbox"
          aria-label="Chords"
          hidden={options.length === 0}
        >
          {editing && guesses.length > 0 && (
            <div className="chord-input-group">
              <div className="chord-input-heading" aria-hidden="true">
                Likely here
              </div>
              <div className="chord-input-row">
                <ul role="group" aria-label="Likely here">
                  {guesses.map((guess, index) => {
                    const written = writeChord(guess);
                    const percent = `${String(Math.round(guess.likelihood * 100))}%`;
                    const current = guess.index === null;
                    return (
                      <li
                        // By the chord, so a chip keeps its place and its
                        // element when another is tried.
                        key={written}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === chosen}
                        aria-current={current || undefined}
                        aria-label={`${written}, ${percent}${current ? ", chosen" : ""}`}
                        data-guess=""
                        data-current={current ? "" : undefined}
                        onClick={() => {
                          choose({ kind: "guess", guess });
                        }}
                      >
                        {written}
                        <small>{percent}</small>
                      </li>
                    );
                  })}
                </ul>
                <Button
                  variant="text"
                  size="small"
                  icon="check"
                  className="chord-input-keep"
                  onClick={onKeep}
                >
                  Keep {writeChord(editing)}
                </Button>
              </div>
            </div>
          )}
          {shown.length > 0 && (
            <div className="chord-input-group">
              <div className="chord-input-heading" aria-hidden="true">
                Suggested
                {shown.some((s) => !s.inSheet) && (
                  <span className="chord-input-legend">
                    <span className="chord-input-swatch" />
                    Not in this sheet yet
                  </span>
                )}
              </div>
              <ul role="group" aria-label="Suggested">
                {shown.map((suggestion, i) => {
                  const index = guesses.length + i;
                  const written = writeChord(suggestion.chord);
                  return (
                    <li
                      key={written}
                      id={optionId(index)}
                      role="option"
                      aria-selected={index === chosen}
                      aria-label={
                        suggestion.inSheet
                          ? undefined
                          : `${written}, not in this sheet yet`
                      }
                      data-new={suggestion.inSheet ? undefined : ""}
                      onClick={() => {
                        pick(suggestion.chord);
                      }}
                    >
                      {written}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
        <div className="chord-input-actions">
          {editing && (
            <Button variant="text" size="small" onClick={onRemove}>
              Remove
            </Button>
          )}
          <Button variant="text" size="small" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </Popover>
      {notChord && <Note id={noteId}>Type a chord, such as Am or G7.</Note>}
    </form>
  );
}

type Option =
  | { kind: "guess"; guess: Guess }
  | { kind: "suggestion"; suggestion: Suggestion };

// A chord likely at the spot: the chord shown, with `index` null, or one of
// its alternatives, with its index in the chord's list, which `onTry` takes.
export type Guess = Alternative & { index: number | null };

// The chord and its alternatives, the most likely first, or none for a
// chord without alternatives. Trying one keeps the order, as each chord
// keeps its likelihood; equal ones go by name, so they don't swap either.
export function likelyHere(chord: GuessedChord | null): Guess[] {
  if (!chord?.alternatives?.length || chord.likelihood === undefined) {
    return [];
  }
  const { root, suffix, bass, likelihood } = chord;
  const guesses: Guess[] = [
    { root, suffix, bass, likelihood, index: null },
    ...chord.alternatives.map((alternative, index) => ({
      ...alternative,
      index,
    })),
  ];
  return guesses.sort(
    (a, b) =>
      b.likelihood - a.likelihood || writeChord(a).localeCompare(writeChord(b)),
  );
}
