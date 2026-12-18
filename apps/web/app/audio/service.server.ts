import type { RecordingAnswer } from "./answer.server";
import { steps, type Step } from "./protocol";

export type AudioRequest =
  { audio: File; lyrics: string } | { action: "status" | "cancel"; id: string };
export type AudioReply =
  | { id: string }
  | { step: Step }
  | { answer: RecordingAnswer }
  | { error: string }
  | { cancelled: true };
export type AudioService = (request: AudioRequest) => Promise<AudioReply>;

interface AudioEnv {
  AUDIO_URL: string;
  AUDIO_PROXY_KEY: string;
  AUDIO_PROXY_SECRET: string;
}

export function audioService(env: AudioEnv): AudioService {
  if (import.meta.env.DEV || env.AUDIO_URL === "fake")
    return (request) => Promise.resolve(fakeAudio(request));
  return async (request) => {
    const body = new FormData();
    if ("audio" in request) {
      body.set("audio", request.audio, "song.mp3");
      body.set("lyrics", request.lyrics);
    } else {
      body.set("action", request.action);
      body.set("id", request.id);
    }
    const response = await fetch(env.AUDIO_URL, {
      method: "POST",
      body,
      // Workers only support follow and manual. Reject redirects below so
      // neither the recording nor the proxy credentials reach another host.
      redirect: "manual",
      headers: {
        "Modal-Key": env.AUDIO_PROXY_KEY,
        "Modal-Secret": env.AUDIO_PROXY_SECRET,
      },
    });
    if (!response.ok)
      throw new Error(`Recording service HTTP ${String(response.status)}`);
    return response.json<AudioReply>();
  };
}

// Local Workers only. Never keep the file. A check advances the fake one
// step, so tests can hold a response at any point without a real clock.
const jobs = new Map<string, { answer: RecordingAnswer; next: number }>();
function fakeAudio(request: AudioRequest): AudioReply {
  if ("audio" in request) {
    const id = crypto.randomUUID();
    const text = request.lyrics
      .trim()
      .replace(/^\[([^\]]+)\]$/gm, "{start_of_verse: $1}")
      .replace(/\r?\n\s*\r?\n/g, "\n{start_of_verse}\n")
      .replace(/^(?!\{)(?=\S)/m, "[G]");
    jobs.set(id, {
      next: 1,
      answer: {
        text,
        escapes: {},
        key: { tonic: "G", minor: false },
        ...(request.audio.name === "untitled.mp3"
          ? {}
          : { title: "Amazing Grace", artist: "Choir" }),
        guesses: [
          [
            ["G", 0.4],
            ["Em", 0.45],
            ["C", 0.08],
          ],
        ],
      },
    });
    return { id };
  }
  const job = jobs.get(request.id);
  if (!job) return { error: "missing" };
  if (request.action === "cancel") {
    jobs.delete(request.id);
    return { cancelled: true };
  }
  const step = (Object.keys(steps) as Step[])[job.next++];
  if (step) return { step };
  jobs.delete(request.id);
  return { answer: job.answer };
}
