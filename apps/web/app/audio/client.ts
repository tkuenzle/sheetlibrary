import type { PhotoAnswer } from "chordsheet";
import { sendChange } from "../changes";
import { steps, type Step } from "./protocol";

export type Progress = { percent: number } | { step: Step; since: number };
const endpoint = "/api/audio-import";

function upload(
  audio: File,
  lyrics: string,
  signal: AbortSignal,
  show: (progress: Progress) => void,
) {
  return new Promise<string>((resolve, reject) => {
    const body = new FormData();
    body.set("audio", audio);
    body.set("lyrics", lyrics);
    const request = new XMLHttpRequest();
    request.open("POST", endpoint);
    request.responseType = "json";
    const abort = () => {
      request.abort();
    };
    signal.addEventListener("abort", abort, { once: true });
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total)
        show({ percent: Math.floor((event.loaded * 100) / event.total) });
    };
    request.upload.onload = () => {
      // The server can now start a job. Keep the response alive on close:
      // we'll need the token to cancel it.
      signal.removeEventListener("abort", abort);
      show({ step: "preparing", since: Date.now() });
    };
    request.onload = () => {
      const reply = request.response as {
        token?: string;
        error?: string;
      } | null;
      if (reply?.token) resolve(reply.token);
      else reject(new Error(reply?.error ?? "failed"));
    };
    request.onabort = request.onerror = () => {
      reject(new Error("failed"));
    };
    request.send(body);
  });
}

function control(
  action: "status" | "cancel",
  token: string,
  signal?: AbortSignal,
) {
  const body = new FormData();
  body.set("token", token);
  return sendChange(`${endpoint}/${action}`, {
    method: "POST",
    body,
    signal,
    keepalive: action === "cancel",
  });
}

function pause(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(wake, 1500);
    function wake() {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("online", wake);
      signal.removeEventListener("abort", wake);
      resolve();
    }
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("online", wake);
    signal.addEventListener("abort", wake, { once: true });
  });
}

export async function readAudio(
  audio: File,
  lyrics: string,
  signal: AbortSignal,
  show: (progress: Progress) => void,
): Promise<PhotoAnswer> {
  let since = Date.now();
  const token = await upload(audio, lyrics, signal, (progress) => {
    if ("since" in progress) since = progress.since;
    if (!signal.aborted) show(progress);
  });
  const cancel = () => {
    void control("cancel", token).catch(() => undefined);
  };
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel, { once: true });
  let missed = 0;
  try {
    const stopped = () => signal.aborted;
    while (!stopped()) {
      const response = await control(
        "status",
        token,
        AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      ).catch(() => undefined);
      if (stopped()) break;
      if (!response || response.status >= 500) {
        if (navigator.onLine && !document.hidden && ++missed >= 5) {
          cancel();
          throw new Error("failed");
        }
      } else {
        if (!response.ok) throw new Error("failed");
        missed = 0;
        const reply = await response.json<{
          step?: Step;
          answer?: PhotoAnswer;
        }>();
        if (stopped()) break;
        if (reply.answer) return reply.answer;
        if (!reply.step || !Object.hasOwn(steps, reply.step))
          throw new Error("failed");
        show({ step: reply.step, since });
      }
      await pause(signal);
    }
    throw new Error("cancelled");
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
