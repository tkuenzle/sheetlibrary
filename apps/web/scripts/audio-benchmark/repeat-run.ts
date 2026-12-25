import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  readRecording,
  type RecordingAnswer,
} from "../../app/audio/answer.server";
import {
  lyrics,
  type Reference,
  type Variant,
} from "../../harness/audio-model";
import { read, song, write } from "./dataset";
import { submit } from "./modal";
import { measureRepeats, wordErrors } from "./repeats";
import { rates } from "./run";
import { isSheetId } from "../photo-test-set/test-set";

const methods = ["current", "guided", "vocals", "free"] as const;
interface Attempt {
  seconds: number;
  answer: RecordingAnswer;
  added: number[];
  lines: { text: string }[];
  cues: Record<string, [number, number]>;
}
export interface Experiment {
  seconds: number;
  shared: number;
  transcript: [number, string, number][];
  syllables: number[][];
  attempts: Partial<
    Record<
      Variant,
      Record<(typeof methods)[number], Attempt> &
        Partial<Record<"grouped" | "warped", Attempt>>
    >
  >;
}

function summarize(ref: Reference, result: Experiment) {
  const price =
    rates.l4 + rates.cores * rates.core + rates.memoryGiB * rates.gib;
  const readings = [];
  for (const variant of ["complete", "missing"] as const) {
    if (variant === "missing" && !ref.omit.length) continue;
    const attempts = result.attempts[variant];
    if (!attempts) throw new Error("Missing experiment input");
    const selected =
      attempts.grouped || attempts.warped
        ? ([...methods, "grouped", "warped"] as const)
        : methods;
    for (const method of selected) {
      const trial = attempts[method];
      if (!trial) throw new Error("Missing repeat method");
      const { answer, added, seconds } = trial;
      const { content } = readRecording(answer, 0);
      readings.push({
        variant,
        method,
        seconds,
        usd: price * seconds,
        ...measureRepeats(ref, variant, content, added, result.syllables),
      });
    }
  }
  const text = lyrics(ref, "complete").text.replace(/^\[.*\]$/gm, "");
  return {
    id: ref.id,
    seconds: result.seconds,
    usd: result.seconds * price,
    shared: result.shared,
    transcription: wordErrors(
      text,
      result.transcript.map((t) => t[1]).join(" "),
    ),
    readings,
  };
}

export async function repeatRun(
  root: string,
  args: string[],
  rescore: boolean,
) {
  const date = rescore
    ? args.shift()
    : new Date().toISOString().replaceAll(":", "-");
  if (!date || !/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(date))
    throw new Error("Invalid run ID");
  const dir = join(root, "audio", "repeats", date);
  if (!rescore) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const ids = rescore
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => f.slice(0, -5))
    : args;
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error("Choose distinct sheet IDs");
  console.error(`Repeat run: ${date}`);
  if (!ids.every(isSheetId)) throw new Error("Invalid recording");
  async function processSong(id: string) {
    const path = join(dir, `${id}.json`);
    if (!rescore) {
      const item = song(root, id);
      const ref = item.load();
      if (!ref.reviewed || statSync(item.mp3).size < 256)
        throw new Error(`Check recording ${id}`);
      const inputs = {
        complete: lyrics(ref, "complete").text,
        ...(ref.omit.length && { missing: lyrics(ref, "missing").text }),
      };
      const result = await submit(item.mp3, JSON.stringify(inputs), true);
      if (
        result &&
        typeof result === "object" &&
        "error" in result &&
        "trace" in result
      ) {
        console.error(id, result.error, result.trace);
        throw new Error("Recognition failed");
      }
      write(path, { ref, result });
    }
    const { ref, result } = read(path) as {
      ref: Reference;
      result: Experiment;
    };
    console.log(JSON.stringify(summarize(ref, result)));
  }
  // Bound concurrent Modal calls. Each successful recording is saved independently.
  const queue = ids.values();
  async function worker() {
    for (const id of queue) {
      try {
        await processSong(id);
      } catch {
        // Model logs, file paths and parser errors can contain private text.
        console.error(`Repeat experiment failed for ${id}`);
        process.exitCode = 1;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
