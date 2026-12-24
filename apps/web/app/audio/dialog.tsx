import "./dialog.css";
import type { PhotoAnswer } from "chordsheet";
import { useEffect, useId, useRef, useState } from "react";
import { elapsed } from "../photos/photo-import-state";
import { Button } from "../ui/button";
import { closeAfterExit } from "../ui/exit";
import { Note } from "../ui/note";
import { readAudio, type Progress } from "./client";
import { MAX_AUDIO, steps } from "./protocol";

function message(code: string) {
  switch (code) {
    case "duration":
      return "Pick an MP3 up to 10 minutes long.";
    case "size":
      return "Pick an MP3 up to 25 MB.";
    case "mp3":
      return "The recording couldn’t be opened. Pick an MP3.";
    case "lyrics":
      return "Paste the lyrics as they’re sung.";
    default:
      return "The recording couldn’t be imported. Try again.";
  }
}

export function AudioImportDialog({
  onClose,
  onRead,
}: {
  onClose: () => void;
  onRead: (answer: PhotoAnswer) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef<AbortController>(null);
  const title = useId();
  const field = useId();
  const hint = useId();
  const [audio, setAudio] = useState<File>();
  const [lyrics, setLyrics] = useState("");
  const [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState("");
  const busy = !!progress;
  const ready =
    audio &&
    audio.size > 0 &&
    audio.size <= MAX_AUDIO &&
    !!lyrics.trim() &&
    !busy;

  useEffect(() => {
    dialog.current?.showModal();
    return () => attempt.current?.abort();
  }, []);

  function close() {
    attempt.current?.abort();
    closeAfterExit(dialog.current);
  }

  async function start() {
    if (!audio || !ready || attempt.current) return;
    const current = new AbortController();
    attempt.current = current;
    setError("");
    setProgress({ percent: 0 });
    try {
      const result = await readAudio(
        audio,
        lyrics,
        current.signal,
        setProgress,
      );
      if (current.signal.aborted || !dialog.current?.open) return;
      if (!(await onRead(result))) throw new Error("failed");
    } catch (reason) {
      if (current.signal.aborted) return;
      attempt.current = null;
      setProgress(undefined);
      setError(message(reason instanceof Error ? reason.message : "failed"));
    }
  }

  return (
    <dialog
      ref={dialog}
      className="photo-import-dialog audio-dialog"
      aria-labelledby={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          close();
        }
      }}
      onCancel={close}
      onClose={() => {
        attempt.current?.abort();
        onClose();
      }}
    >
      <form
        className="photo-import"
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <h2 id={title}>Import from a recording</h2>
        <div className="import-field">
          <div className="audio-file">
            <input
              type="file"
              accept=".mp3,audio/mpeg"
              hidden
              disabled={busy}
              ref={input}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setAudio(file);
                setError(
                  file.size > MAX_AUDIO
                    ? message("size")
                    : !file.size
                      ? message("mp3")
                      : "",
                );
              }}
            />
            <Button
              variant="tonal"
              icon="playArrow"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              Pick MP3
            </Button>
            {audio && <span>{audio.name}</span>}
          </div>
          <p>Up to 25 MB and 10 minutes</p>
        </div>
        <div className="import-field">
          <label htmlFor={field}>Lyrics</label>
          <textarea
            id={field}
            aria-describedby={hint}
            value={lyrics}
            disabled={busy}
            onChange={(event) => {
              setLyrics(event.target.value);
            }}
            placeholder="Paste the lyrics here"
            required
          />
          <p id={hint}>
            Leave a blank line between sections, so missing repeats can be added
          </p>
        </div>
        {progress && <RecordingProgress progress={progress} />}
        {error && (
          <div role="status">
            <Note>{error}</Note>
          </div>
        )}
        <div className="photo-import-actions">
          <Button variant="text" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready}>
            Import
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function RecordingProgress({ progress }: { progress: Progress }) {
  const id = useId();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
    };
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return (
    <div className="photo-import-progress">
      {"percent" in progress ? (
        <>
          <label
            htmlFor={id}
          >{`Uploading the recording… ${String(progress.percent)}%`}</label>
          <progress id={id} value={progress.percent} max={100} />
        </>
      ) : (
        <>
          <p className="photo-import-reading">
            <span role="status">{steps[progress.step]}</span>
            <span className="photo-import-time">
              {elapsed(progress.since, now)}
            </span>
          </p>
          <div className="photo-import-working" aria-hidden="true">
            <div />
          </div>
          <p className="photo-import-hint">This can take a few minutes</p>
        </>
      )}
    </div>
  );
}
