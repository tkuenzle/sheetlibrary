import { Fragment, useEffect, useState, type RefObject } from "react";
import { writeChord, type Line } from "chordsheet";
import { time } from "./review-player";
import {
  passageRows,
  sameWords,
  type Comparison,
  type Passage,
  type Reference,
} from "./audio-model";

function title({ sung, index }: Passage, length: number) {
  if (sung) return `Sung line ${String(index + 1)}`;
  if (!index) return "Intro";
  if (index === length) return "Outro";
  return `Break after sung line ${String(index)}`;
}

function Reading({ line }: { line: Line }) {
  const { chords, text } = line;
  if (!chords.length) return <em>No chords</em>;
  return (
    <span>
      {text.slice(0, chords[0]?.at)}
      {chords.map((chord, i) => (
        <Fragment key={i}>
          <b>{writeChord(chord)}</b>
          {text.slice(chord.at, chords[i + 1]?.at)}
        </Fragment>
      ))}
    </span>
  );
}

export function ComparisonBar({
  comparison,
  draft,
  version,
  showIntro,
  play,
  pause,
  mark,
  insert,
}: {
  comparison: Comparison;
  draft: Reference;
  version: number;
  showIntro: RefObject<boolean>;
  play: (cue: [number, number | null]) => void;
  pause: () => void;
  mark: (lines: number[], unsure: boolean) => void;
  insert: (passage: Passage) => void;
}) {
  const [details, setDetails] = useState(true);
  const [position, setPosition] = useState(0);
  const [revealed, reveal] = useState(false);
  const passages = comparison.passages.filter((p) => details || !p.detailOnly);
  const current = passages[position];
  const rows =
    current && sameWords(draft, comparison)
      ? passageRows(draft, current)
      : null;
  const start = rows?.start,
    end = rows?.end;
  const selected = rows
    ? Array.from({ length: rows.end - rows.start }, (_, i) => rows.start + i)
    : [];

  function go(i: number) {
    pause();
    reveal(false);
    setPosition(i);
  }

  // ProseMirror owns the editable DOM and removes attributes set on its lines.
  let lineNumber = 0;
  const selectors = draft.sheet.sections.flatMap((section, i) =>
    section.lines.flatMap((_, j) =>
      selected.includes(lineNumber++)
        ? [
            `.review .ProseMirror .section:nth-child(${String(i + 1)}) .line:nth-child(${String(j + 1)})`,
          ]
        : [],
    ),
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (showIntro.current) {
        showIntro.current = false;
        window.scrollTo(0, 0);
        return;
      }
      if (start === undefined || end === undefined) return;
      const lines = document.querySelectorAll(".ProseMirror .line");
      const target = lines[start] ?? lines[start - 1];
      if (!target) return;
      const header = document.querySelector(".review header");
      if (header && revealed) header.scrollTop = header.scrollHeight;
      window.scrollBy(
        0,
        target.getBoundingClientRect().top - (header?.clientHeight ?? 0) - 70,
      );
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [start, end, version, current, revealed, showIntro]);

  return (
    <div className="comparison">
      {!!selectors.length && (
        <style>{`${selectors.join(",")} { background: var(--accent-soft); box-shadow: -4px 0 var(--accent); }`}</style>
      )}
      <div className="controls">
        <strong>Second review</strong>
        <label>
          <input
            type="checkbox"
            checked={details}
            onChange={() => {
              setDetails(!details);
              go(0);
            }}
          />{" "}
          Include bass &amp; extension differences
        </label>
        <small>Edits stay in a separate copy.</small>
      </div>
      {!current ? (
        <p>No differences for this selection.</p>
      ) : (
        <>
          <div className="controls">
            <button
              disabled={!position}
              onClick={() => {
                go(position - 1);
              }}
            >
              Previous
            </button>
            <select
              aria-label="Disagreement"
              value={position}
              onChange={(e) => {
                go(Number(e.target.value));
              }}
            >
              {passages.map((p, i) => (
                <option key={i} value={i}>
                  {i + 1}/{passages.length} · {p.cue && `${time(p.cue[0])} · `}
                  {title(p, comparison.words.length)}
                </option>
              ))}
            </select>
            <button
              disabled={position + 1 === passages.length}
              onClick={() => {
                go(position + 1);
              }}
            >
              Next
            </button>
            <button
              className="primary"
              disabled={!current.cue}
              onClick={() => {
                if (current.cue) play(current.cue);
              }}
            >
              {current.cue ? "Replay with context" : "No timing"}
            </button>
            <button
              aria-expanded={revealed}
              onClick={() => {
                reveal(!revealed);
              }}
            >
              {revealed ? "Hide import" : "Reveal import"}
            </button>
            {!rows ? (
              <small>Lyrics changed. Follow the original by ear.</small>
            ) : selected.length ? (
              <label>
                <input
                  type="checkbox"
                  checked={selected.every((n) => draft.unsure.includes(n))}
                  onChange={(e) => {
                    mark(selected, e.target.checked);
                  }}
                />{" "}
                Unsure about passage
              </label>
            ) : current.index > 0 ? (
              <button
                onClick={() => {
                  insert(current);
                }}
              >
                Add instrumental
              </button>
            ) : null}
          </div>
          <div className="readings">
            <strong>First review</strong>
            <Reading line={current.original} />
            {revealed && (
              <>
                <strong>Import</strong>
                <Reading line={current.imported} />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
