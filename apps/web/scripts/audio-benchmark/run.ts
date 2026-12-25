import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  lyrics,
  type Reference,
  type Variant,
} from "../../harness/audio-model";
import { read, song, write } from "./dataset";
import { evaluate, type Job } from "./modal";
import { report, scoringVersion } from "./report";

// USD / second, https://modal.com/pricing (2026-12-19).
export const rates = {
  l4: 0.000206,
  core: 0.0000131,
  gib: 0.00000222,
  cores: 4,
  memoryGiB: 16,
};
export interface Reading {
  ref: Reference;
  version: string;
  input: string;
  variant: Variant;
  elapsed: number;
  cost: number | null;
  job: Job | { error: "unavailable"; seconds: null };
}
export interface Run {
  date: string;
  revision: string;
  threshold: number;
  rates: typeof rates;
  readings: Reading[];
}
function digest(content: string | Buffer) {
  return createHash("sha256").update(content).digest("hex");
}

export async function run(
  root: string,
  ids: string[],
  threshold: number,
  submit = evaluate,
) {
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error("Choose distinct sheet IDs");
  if (!(threshold >= 0 && threshold <= 1)) throw new Error("Invalid threshold");
  const inputs = ids.map((id) => {
    const data = song(root, id);
    const ref = data.load();
    if (!ref.reviewed) throw new Error(`Review ${id} first`);
    const bytes = readFileSync(data.mp3);
    if (bytes.length < 256 || bytes.length > 25_000_000)
      throw new Error(`Check MP3 and Git LFS for ${id}`);
    const version = digest(JSON.stringify([ref, digest(bytes)]));
    return { data, ref, version };
  });
  const date = new Date().toISOString().replaceAll(":", "-");
  const revision = execFileSync("git", ["describe", "--always", "--dirty"], {
    encoding: "utf8",
  }).trim();
  const result: Run = { date, revision, threshold, rates, readings: [] };
  const folder = join(root, "audio", "runs", date);
  mkdirSync(join(root, "audio", "runs"), { recursive: true });
  mkdirSync(folder);
  for (const { ref, data, version } of inputs) {
    for (const variant of ["complete", "missing"] as const) {
      if (variant === "missing" && !ref.omit.length) continue;
      const input = lyrics(ref, variant).text;
      console.error(`${ref.id} · ${variant}`);
      const start = performance.now();
      let job: Reading["job"];
      try {
        job = await submit(data.mp3, input);
      } catch {
        job = { error: "unavailable", seconds: null };
      }
      const elapsed = (performance.now() - start) / 1000;
      const cost =
        job.seconds === null
          ? null
          : job.seconds *
            (rates.l4 + rates.cores * rates.core + rates.memoryGiB * rates.gib);
      result.readings.push({
        ref,
        version,
        variant,
        input,
        job,
        elapsed,
        cost,
      });
      write(join(folder, "run.json"), result);
      // Let the reviewer replay lines without paying for a second alignment.
      if (variant === "complete" && "answer" in job) {
        write(join(data.directory, "playback.json"), {
          text: input,
          cues: job.cues,
        });
      }
    }
  }
  const summary = summarize(root, result);
  write(join(folder, "summary.json"), summary);
  return { result, summary };
}

export function summarize(root: string, result: Run) {
  return { scoringVersion, groups: report(result, history(root, result.date)) };
}

export function saved(root: string, date: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(date))
    throw new Error("Invalid run ID");
  return read(join(root, "audio", "runs", date, "run.json")) as Run;
}

function* history(root: string, before: string) {
  const folder = join(root, "audio", "runs");
  for (const name of readdirSync(folder).sort().reverse()) {
    if (name < before && name.endsWith("Z")) yield saved(root, name);
  }
}
