import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { RecordingAnswer } from "../../app/audio/answer.server";
import { lyrics, type Cues } from "../../harness/audio-model";
import { read, type song, write } from "./dataset";

interface Evidence {
  beats: [start: number, end: number, chord: string | null][];
  downbeats: number[];
  words: {
    line: number;
    start: number;
    t0: number;
    t1: number;
    chars: Record<string, number>;
    ends: Record<string, number>;
  }[];
}

export type Job = { seconds: number } & (
  | {
      answer: RecordingAnswer;
      added?: number[]; // Sung output lines the lyrics left out.
      cues: Cues; // By supplied line.
      syllables: number[][];
      evidence?: Evidence; // Older saved jobs only have line times.
    }
  | { error: "failed" }
);

export async function evaluate(mp3: string, text: string): Promise<Job> {
  return (await submit(mp3, text, false)) as Job;
}

export async function submit(mp3: string, text: string, repeats: boolean) {
  const work = mkdtempSync(join(tmpdir(), "audio-job-"));
  try {
    writeFileSync(join(work, "lyrics.txt"), text);
    await promisify(execFile)(
      "modal",
      [
        "run",
        "--quiet",
        "--env",
        "main",
        "benchmark.py",
        ...(repeats ? ["--repeats"] : []),
        "--recording",
        mp3,
        "--work",
        work,
      ],
      { cwd: resolve("../../services/audio-import") },
    );
    return read(join(work, "result.json"));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export async function playback(
  data: ReturnType<typeof song>,
  generate: boolean,
) {
  const path = join(data.directory, "playback.json");
  const { text } = lyrics(data.load(), "complete");
  if (existsSync(path)) {
    const cached = read(path) as { text: string; cues: Cues };
    if (cached.text === text) return cached.cues;
  }
  if (!generate) return {};
  const result = await evaluate(data.mp3, text);
  if ("error" in result) throw new Error("Alignment failed");
  write(path, { text, cues: result.cues });
  return result.cues;
}
