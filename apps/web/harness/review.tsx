import "../app/app.css";
import "./review.css";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  keysToMoveTo,
  songKey,
  transposeSheet,
  writeKey,
  type ChordSheet,
} from "chordsheet";
import {
  SheetEditor,
  type SheetEditorHandle,
} from "../app/editor/sheet-editor";
import {
  addBreak,
  instrumental,
  linesOf,
  lyrics,
  sameWords,
  type Comparison,
  type Reference,
  type Cues,
} from "./audio-model";
import { ComparisonBar } from "./comparison";

function toggle(list: number[], i: number) {
  return list.includes(i)
    ? list.filter((n) => n !== i)
    : [...list, i].sort((a, b) => a - b);
}

function Review({
  initial,
  comparison,
  index,
  count,
}: {
  initial: Reference;
  comparison?: Comparison;
  index: number;
  count: number;
}) {
  const [ref, setRef] = useState(initial);
  const [version, reload] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [message, status] = useState(initial.reviewed ? "Reviewed" : "Draft");
  const [busy, setBusy] = useState(false);
  const editor = useRef<SheetEditorHandle>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const key = songKey(ref.sheet);
  const keys = keysToMoveTo(key?.minor ?? false).flat();
  const base = `/private/${String(index)}`;
  const [cues, setCues] = useState<Cues>(comparison?.cues ?? {});
  const [timing, setTiming] = useState(false);
  const stop = useRef<number | null>(null);
  const complete = lyrics(ref, "complete");
  const [savedText, setSavedText] = useState(complete.text);
  const [timedText, setTimedText] = useState("");

  useEffect(() => {
    if (comparison) return;
    let active = true;
    void fetch(`${base}/cues`)
      .then(async (response) => {
        if (!response.ok) return;
        const saved = await response.json<Cues>();
        if (active && Object.keys(saved).length) {
          setCues(saved);
          setTimedText(savedText);
        }
      })
      .catch(() => {
        if (active) status("Could not load playback times");
      });
    return () => {
      active = false;
    };
  }, [base, savedText, comparison]);

  async function align() {
    setTiming(true);
    try {
      const response = await fetch(`${base}/cues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      setCues(await response.json<Cues>());
      setTimedText(savedText);
    } catch {
      status("Timing failed. Check Modal and retry.");
    } finally {
      setTiming(false);
    }
  }
  function play([start, end]: [number, number | null], padding = 0.5) {
    const player = audio.current;
    if (!player) return;
    stop.current = end === null ? null : end + padding;
    player.currentTime = Math.max(0, start - padding);
    void player.play().catch(() => {
      status("Could not play recording");
    });
  }

  useEffect(() => {
    const player = audio.current;
    let url = "";
    const controller = new AbortController();
    void fetch(`${base}/mp3`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (player && !controller.signal.aborted)
          player.src = url = URL.createObjectURL(blob);
      })
      .catch(() => {
        if (!controller.signal.aborted) status("Recording unavailable");
      });
    return () => {
      controller.abort();
      URL.revokeObjectURL(url);
    };
  }, [base]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  function changed() {
    setDirty(true);
    status("Unsaved");
  }
  function current(): Reference | null {
    const result = editor.current?.handBack();
    if (!result?.ok) {
      status(result?.problems[0]?.message ?? "Check the sheet");
      return null;
    }
    const sheet = result.sheet;
    const structure = ({ sections }: ChordSheet) =>
      JSON.stringify(sections.map((s) => s.lines.map((l) => l.text)));
    const reset = structure(sheet) !== structure(ref.sheet);
    if (
      reset &&
      (ref.omit.length || ref.unsure.length) &&
      !confirm(
        "Lyrics changed. Clear the unsure and omission marks and select them again?",
      )
    )
      return null;
    return {
      ...ref,
      sheet,
      ...(reset ? { omit: [], unsure: [] } : {}),
      reviewed: false,
    };
  }
  function update(edit: (draft: Reference) => void) {
    const next = current();
    if (!next) return;
    edit(next);
    setRef(next);
    reload((n) => n + 1);
    changed();
  }
  async function save(reviewed: boolean) {
    const next = current();
    if (!next) return;
    next.reviewed = reviewed;
    setRef(next);
    reload((n) => n + 1);
    setBusy(true);
    try {
      const response = await fetch(`${base}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error();
      status(reviewed ? "Reviewed" : "Draft saved");
      setSavedText(lyrics(next, "complete").text);
      setDirty(false);
    } catch {
      status("Save failed. Check line selections and retry.");
    } finally {
      setBusy(false);
    }
  }
  function insert(after: number, mode: "intro" | "copy" | "chords") {
    const next = current();
    if (!next) return;
    const sections = next.sheet.sections;
    const section = sections[after];
    if (mode !== "intro" && !section) {
      status("Sections changed. Save a draft to refresh the list.");
      return;
    }
    const copy = !section
      ? { lines: [{ text: "", chords: [{ root: key?.tonic ?? "C", at: 0 }] }] }
      : mode === "chords"
        ? instrumental(section)
        : structuredClone(section);
    if (!copy.lines.length) {
      status("This section has no chords to copy.");
      return;
    }
    const start = sections
      .slice(0, after + 1)
      .reduce((n, s) => n + s.lines.length, 0);
    sections.splice(after + 1, 0, copy);
    for (const field of ["omit", "unsure"] as const) {
      next[field] = next[field].map((n) =>
        n >= start ? n + copy.lines.length : n,
      );
    }
    setRef(next);
    reload((n) => n + 1);
    changed();
  }
  let occurrence = 0;
  const timed = comparison
    ? sameWords(ref, comparison)
    : timedText === complete.text;
  return (
    <main className="review">
      <header>
        <div className="controls">
          <strong>
            Recording {index + 1} / {count}
          </strong>
          <small>
            {ref.id} · {ref.set}
          </small>
          {count > 1 && (
            <a href={`?song=${String((index + 1) % count)}`}>Next song</a>
          )}
          <span role="status">{message}</span>
          <button disabled={busy} onClick={() => void save(false)}>
            Save draft
          </button>
          <button
            disabled={busy}
            className="primary"
            onClick={() => void save(true)}
          >
            Mark reviewed
          </button>
        </div>
        <div className="controls">
          <audio
            ref={audio}
            controls
            aria-label="Recording"
            onPointerDown={() => {
              stop.current = null;
            }}
            onTimeUpdate={(e) => {
              if (
                stop.current !== null &&
                e.currentTarget.currentTime >= stop.current
              ) {
                e.currentTarget.pause();
                stop.current = null;
              }
            }}
          />
          <select
            aria-label="Speed"
            onChange={(e) => {
              if (audio.current)
                audio.current.playbackRate = Number(e.target.value);
            }}
          >
            <option value="1">1×</option>
            <option value="0.75">0.75×</option>
            <option value="0.5">0.5×</option>
          </select>
          <label>
            Transpose{" "}
            <select
              disabled={busy}
              value={key ? writeKey(key) : ""}
              onChange={(e) => {
                const to = keys.find((k) => writeKey(k) === e.target.value);
                if (to)
                  update((next) => {
                    next.sheet = {
                      ...transposeSheet(next.sheet, key ?? to, to),
                      key: to,
                    };
                  });
              }}
            >
              {!key && <option value="">Key</option>}
              {keys.map((k) => (
                <option key={writeKey(k)}>{writeKey(k)}</option>
              ))}
            </select>
          </label>
          {!comparison && (
            <button
              disabled={busy}
              onClick={() => {
                insert(-1, "intro");
              }}
            >
              Add intro
            </button>
          )}
        </div>
        {comparison && (
          <div inert={busy}>
            <ComparisonBar
              comparison={comparison}
              draft={ref}
              version={version}
              play={(cue) => {
                play(cue, 2);
              }}
              pause={() => audio.current?.pause()}
              mark={(lines, unsure) => {
                const rest = ref.unsure.filter((n) => !lines.includes(n));
                setRef({
                  ...ref,
                  unsure: unsure
                    ? [...rest, ...lines].sort((a, b) => a - b)
                    : rest,
                });
                changed();
              }}
              insert={(passage) => {
                update((next) => {
                  if (sameWords(next, comparison))
                    addBreak(next, passage, key?.tonic ?? "C");
                });
              }}
            />
          </div>
        )}
      </header>
      <div className="columns" inert={busy}>
        <div>
          <p>
            Click a line first. Click a chord to edit, drag to move, or use
            Ctrl/⌘ K to add. Save a draft to refresh the line list.
          </p>
          <SheetEditor
            ref={editor}
            key={version}
            sheet={ref.sheet}
            sheetKey={key}
            onChange={changed}
          />
        </div>
        <aside>
          <h2>Listening notes</h2>
          {!comparison && !timed && (
            <button
              disabled={timing || busy || dirty}
              onClick={() => void align()}
            >
              {timing
                ? "Finding lines…"
                : dirty
                  ? "Save before timing lines"
                  : "Time lines on Modal (paid)"}
            </button>
          )}
          <p>
            Unsure skips a line when scoring. Omit removes it only in the
            missing-repeat test.
          </p>
          {ref.sheet.sections.map((section, i) => (
            <section key={i}>
              <div className="controls">
                <strong>{section.label ?? `Section ${String(i + 1)}`}</strong>
                <button
                  onClick={() => {
                    insert(i, "copy");
                  }}
                >
                  Copy section
                </button>
                <button
                  onClick={() => {
                    insert(i, "chords");
                  }}
                >
                  Copy chords only
                </button>
              </div>
              {section.lines.map((line) => {
                const n = occurrence++;
                const cue = timed
                  ? cues[complete.occurrences.indexOf(n)]
                  : undefined;
                return (
                  <div className="note" key={n}>
                    {cue && (
                      <button
                        aria-label={`Play line ${String(n + 1)}`}
                        onClick={() => {
                          play(cue);
                        }}
                      >
                        ▶
                      </button>
                    )}
                    <span>{line.text.trim() || "Instrumental"}</span>
                    {(["unsure", "omit"] as const).map((field) =>
                      field === "omit" && !line.text.trim() ? null : (
                        <label key={field}>
                          <input
                            type="checkbox"
                            checked={ref[field].includes(n)}
                            onChange={() => {
                              setRef({
                                ...ref,
                                [field]: toggle(ref[field], n),
                              });
                              changed();
                            }}
                          />
                          {field === "omit" ? "Omit" : "Unsure"}
                        </label>
                      ),
                    )}
                  </div>
                );
              })}
            </section>
          ))}
          {!linesOf(ref.sheet).length && <p>Add a line and save a draft.</p>}
        </aside>
      </div>
    </main>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("Missing root");
const root = createRoot(container);
const response = await fetch("/private/songs");
const songs =
  await response.json<{ ref: Reference; comparison?: Comparison }[]>();
const index = Number(new URLSearchParams(location.search).get("song"));
const initial = songs[index];
if (initial)
  root.render(
    <Review
      initial={initial.ref}
      comparison={initial.comparison}
      index={index}
      count={songs.length}
    />,
  );
