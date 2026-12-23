import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPhotoAnswer } from "chordsheet";
import { expect, it, vi } from "vitest";
import { read, song, write } from "./dataset";
import { playback, type Job } from "./modal";
import { comparisons } from "./compare";
import { run, saved } from "./run";
import { report, scoringVersion } from "./report";
import { execFileSync } from "node:child_process";

export function prepare(root: string, id: string) {
  const folder = join(root, "songs", id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "song.mp3"), Buffer.alloc(300));
  write(join(folder, "expected.json"), {
    id,
    content: readPhotoAnswer("[C]Sing\n[D]Sing").content,
  });
  const data = song(root, id);
  data.save({ ...data.prepare("tuning"), reviewed: true, omit: [1] });
  return data;
}
export const answer: Job = {
  seconds: 10,
  cues: { 0: [1, 2], 1: [3, 4] },
  syllables: [[0], [0]],
  answer: {
    text: "[C]Sing\n[D]Sing",
    title: "Private",
    artist: "Hidden",
    escapes: {},
    key: { tonic: "C", minor: false },
    guesses: [
      [
        ["C", 0.8],
        ["D", 0.1],
        ["A", 0.01],
      ],
      [
        ["D", 0.4],
        ["G", 0.2],
        ["A", 0.1],
      ],
    ],
  },
};
it("preserves inputs and guesses alongside a failed reading", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "runs-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const id = "abcdefghijkl";
  prepare(root, id);
  const measured: Job = {
    ...answer,
    evidence: {
      beats: [
        [0, 1, null],
        [1, 3, "C"],
        [3, 4, "D"],
      ],
      downbeats: [1],
      words: [
        { line: 0, start: 0, t0: 1, t1: 2, chars: { 0: 1 }, ends: { 0: 2 } },
      ],
    },
  };
  const submit = vi
    .fn<() => Promise<Job>>()
    .mockResolvedValueOnce(measured)
    .mockRejectedValueOnce(new Error("Private"));
  const { result } = await run(root, [id], 0.62, submit);
  expect(result.readings[0]?.cost).toBeCloseTo(0.0029392, 9);
  expect(result.readings[1]).toMatchObject({
    input: "Sing",
    variant: "missing",
    job: { error: "unavailable" },
    cost: null,
  });
  expect(saved(root, result.date)).toEqual(result);
  expect(saved(root, result.date).readings[0]?.job).toEqual(measured);
  expect(await playback(song(root, id), false)).toEqual(answer.cues);
  const original = song(root, id).load();
  const copies = comparisons(root, result.date);
  expect(copies).toHaveLength(1);
  const copy = copies[0];
  if (!copy) throw new Error();
  expect(copy.load().reviewed).toBe(false);
  expect(copy.comparison.cues).toEqual(answer.cues);
  expect(copy.comparison.passages).toEqual([]);
  const edited = { ...copy.load(), unsure: [0], reviewed: true };
  copy.save(edited);
  expect(comparisons(root, result.date)[0]?.load()).toEqual(edited);
  expect(() => {
    copy.save({ ...edited, set: "test" });
  }).toThrow();
  expect(song(root, id).load()).toEqual(original);
  expect(saved(root, result.date)).toEqual(result);
  const groups = report(saved(root, result.date));
  expect(
    read(join(root, "audio", "runs", result.date, "summary.json")),
  ).toEqual({
    scoringVersion,
    groups,
  });
  expect(groups.map((g) => [g.variant, g.exact.failures])).toEqual([
    ["complete", 0],
    ["missing", 1],
  ]);
  expect(groups[0]?.exact.overall?.errorRecall).toBeNull();
  expect(groups[1]?.exact.overall).toBeNull();
  expect(JSON.stringify(groups)).not.toMatch(
    /Private|Hidden|\bSing\b|guesses|lyrics|mp3|title|revision|evidence|downbeats|chars/i,
  );
  expect(submit).toHaveBeenCalledTimes(2);
});
it("reproduces the public summary from the saved run alone", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "offline-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const id = "abcdefghijkl";
  const data = prepare(root, id);
  data.save({ ...data.load(), omit: [] });
  const { result } = await run(root, [id], 0.62, () => Promise.resolve(answer));
  const folder = join(root, "audio", "runs", result.date);
  const original = join(folder, "summary.json");
  const raw = join(folder, "run.json");
  // An older score must neither influence the new report nor be overwritten.
  write(original, { scoringVersion: 1, groups: [] });
  const before = [readFileSync(original), readFileSync(raw)];
  rmSync(join(root, "songs"), { recursive: true });
  rmSync(join(root, "audio", "references"), { recursive: true });
  const json = execFileSync(
    process.execPath,
    ["scripts/audio-benchmark.ts", "rescore", root, result.date],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  expect(JSON.parse(json)).toEqual(report(result));
  expect([readFileSync(original), readFileSync(raw)]).toEqual(before);
  expect(json).not.toMatch(
    /Private|Hidden|\bSing\b|guesses|lyrics|mp3|title|revision/i,
  );
});
it("separates a short intro from a wrong verse chord by song and overall", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "runs-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const ids = ["abcdefghijkl", "ABCDEFGHIJKM"];
  for (const id of ids) {
    const data = prepare(root, id);
    data.save({
      ...data.load(),
      omit: [],
      sheet: readPhotoAnswer("[G] [F]\n\n[C]Sing\n[A]Sing").content,
    });
  }
  const { summary } = await run(root, ids, 0.62, () => Promise.resolve(answer));
  for (const rule of ["simplified", "exact"] as const) {
    const report = summary.groups[0]?.[rule];
    expect(report?.songs[0]?.metrics).toMatchObject({
      rightSung: 1,
      wrongSung: 1,
      missingSung: 0,
      extraSung: 0,
      rightInstrumental: 0,
      wrongInstrumental: 0,
      missingInstrumental: 2,
      extraInstrumental: 0,
    });
    expect(report?.overall).toMatchObject({
      right: 2,
      wrong: 2,
      missing: 4,
      extra: 0,
      wrongSung: 2,
      missingInstrumental: 4,
    });
  }
});
it("reports changes that crossed a break by song and overall", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "runs-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const ids = ["abcdefghijkl", "ABCDEFGHIJKM"];
  for (const id of ids) {
    const data = prepare(root, id);
    data.save({
      ...data.load(),
      omit: [],
      sheet: readPhotoAnswer("[G] [C]\n\nSing\n[D]Sing").content,
    });
  }
  const { summary } = await run(root, ids, 0.62, () => Promise.resolve(answer));
  for (const rule of ["simplified", "exact"] as const) {
    const report = summary.groups[0]?.[rule];
    expect(report?.songs.map((s) => s.metrics?.crossed)).toEqual([1, 1]);
    expect(report?.overall).toMatchObject({
      crossed: 2,
      rightInstrumental: 2,
      missingInstrumental: 2,
      extra: 0,
    });
  }
});
it("compares matching versions and pools counts within each set and variant", async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "runs-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const ids = ["abcdefghijkl", "ABCDEFGHIJKM", "123456789012"];
  for (const id of ids) prepare(root, id);
  const { result } = await run(root, ids, 0.62, (_mp3, text) =>
    Promise.resolve(
      text === "Sing"
        ? {
            ...answer,
            syllables: [[0]],
            answer: {
              ...answer.answer,
              text: "[D]Sing",
              guesses: answer.answer.guesses.slice(1),
            },
          }
        : structuredClone(answer),
    ),
  );
  for (const r of result.readings) if (r.ref.id === ids[2]) r.ref.set = "test";
  const previous = structuredClone(result);
  const first = result.readings[0];
  if (!first || "error" in first.job) throw new Error();
  first.job.answer.text = "[C]Sing\nSing";
  first.job.answer.guesses = first.job.answer.guesses.slice(0, 1);
  const groups = report(result, [previous]);
  expect(groups.map((g) => [g.set, g.variant])).toEqual([
    ["tuning", "complete"],
    ["tuning", "missing"],
    ["test", "complete"],
    ["test", "missing"],
  ]);
  expect(groups[0]?.exact.songs[0]?.delta?.recall).toBe(-0.5);
  expect(groups[0]?.exact.overall?.f1).toBeCloseTo(6 / 7);
  expect(groups[1]?.exact.repeatDelta).toMatchObject({ songs: 2, recall: -1 });
  first.version = "edited";
  const edited = report(result, [previous]);
  expect(edited[0]?.exact.songs[0]?.delta).toBeNull();
  expect(edited[0]?.exact.delta).toBeNull();
  expect(edited[0]?.exact.songs[1]?.delta?.recall).toBe(0);
});
