import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readPhotoAnswer } from "chordsheet";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fakeAnswer } from "../../app/photos/fake-photo-model.server";
import { LONG_EDGE } from "../../app/photos/shrink";
import {
  type FailedReading,
  type Reading,
  readJson,
  rescoreRun,
  runSetup,
  type SetupFile,
  type SongResult,
} from "./run";
import { findSetup, type Reader } from "./setups";
import { summarize } from "./summary";

const fake = findSetup("fake");
if (!fake) throw new Error("No fake setup");

const ID = "k3X9vQ2mLp7a";
const OTHER_ID = "Zq81mmNb0x_c";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});

// A test set with songs whose expected sheet is the fake's answer, "Amazing
// Grace", which is in the public domain. Each has one photo, larger than
// the app sends.
async function testSet(ids = [ID]): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "photo-benchmark-"));
  dirs.push(dir);
  const photo = await sharp({
    create: { width: 3000, height: 2250, channels: 3, background: "white" },
  })
    .jpeg()
    .toBuffer();
  const { title, content } = readPhotoAnswer(fakeAnswer);
  ids.forEach((id, index) => {
    const song = join(dir, "songs", `amazing-grace-${String(index)}`);
    mkdirSync(join(song, "photos"), { recursive: true });
    writeFileSync(
      join(song, "expected.json"),
      JSON.stringify({ id, revision: 2, title, content }),
    );
    writeFileSync(join(song, "photos", "01.jpg"), photo);
  });
  return dir;
}

function reader(answers: (string | Error)[] = []): Reader {
  let call = 0;
  return vi.fn(() => {
    const answer = answers[call++] ?? fakeAnswer;
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve({
          text: answer,
          model: "fake",
          inputTokens: 1000,
          outputTokens: 500,
        });
  });
}

const DATE = "2026-12-01";

describe("run", () => {
  it("reads each song three times and writes the run", async () => {
    const dir = await testSet();
    const read = reader();
    const { folder, results } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: read,
      date: DATE,
    });
    expect(folder).toBe("runs/2026-12-01-fake");
    expect(read).toHaveBeenCalledTimes(3);

    const [photos] = vi.mocked(read).mock.calls[0] ?? [];
    expect(photos).toHaveLength(1);
    expect(photos?.[0]?.type).toBe("image/jpeg");
    const size = await sharp(
      Buffer.from(await (photos?.[0] ?? new Blob()).arrayBuffer()),
    ).metadata();
    expect(size.width).toBe(LONG_EDGE);

    const root = join(dir, folder);
    expect(readJson(join(root, "setup.json")) as SetupFile).toMatchObject({
      setup: "fake",
      variant: "photos",
      runsPerSong: 3,
      longEdge: LONG_EDGE,
    });
    expect(readdirSync(join(root, ID)).sort()).toEqual([
      "answer-1.txt",
      "answer-2.txt",
      "answer-3.txt",
      "result.json",
    ]);
    expect(readFileSync(join(root, ID, "answer-1.txt"), "utf8")).toBe(
      fakeAnswer,
    );
    const result = readJson(join(root, ID, "result.json")) as SongResult;
    expect(result).toEqual(results[0]);
    expect(result.readings.map((r) => (r as Reading).score)).toEqual([
      100, 100, 100,
    ]);
  });

  it("keeps a failed reading with its error, and goes on", async () => {
    const dir = await testSet();
    const { results } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: reader([new Error("The model stopped with refusal")]),
      date: DATE,
    });
    const readings = results[0]?.readings ?? [];
    expect(readings[0]).toEqual({
      run: 1,
      error: "The model stopped with refusal",
    } satisfies FailedReading);
    expect(readings).toHaveLength(3);
  });

  it("refuses to write over a run", async () => {
    const dir = await testSet();
    const options = { testSet: dir, setup: fake, reader: reader(), date: DATE };
    await runSetup(options);
    await expect(runSetup(options)).rejects.toThrow(/already exists/);
  });

  it("leaves out a song without the variant's photos", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const song = join(dir, "songs", "amazing-grace-0");
    mkdirSync(join(song, "prep-crop"));
    writeFileSync(
      join(song, "prep-crop", "01.jpg"),
      readFileSync(join(song, "photos", "01.jpg")),
    );
    const log = vi.fn();
    const { folder, results } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: reader(),
      variant: "prep-crop",
      date: DATE,
      log,
    });
    expect(folder).toBe("runs/2026-12-01-fake-prep-crop");
    expect(results.map((result) => result.id)).toEqual([ID]);
    expect(log).toHaveBeenCalledWith(
      "songs/amazing-grace-1: no photos in prep-crop/, left out",
    );
  });
});

describe("rescore", () => {
  it("gives the same results for an unchanged run", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const { folder, results } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: reader(["{title: Amazing}\nAmazing grace"]),
      date: DATE,
    });
    const answer = join(dir, folder, ID, "answer-1.txt");
    const before = readFileSync(answer, "utf8");
    expect(rescoreRun(dir, folder)).toEqual(results);
    expect(readFileSync(answer, "utf8")).toBe(before);
  });

  it("scores against the expected sheet as it is now", async () => {
    const dir = await testSet();
    const { folder } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: reader(),
      date: DATE,
    });
    const file = join(dir, "songs", "amazing-grace-0", "expected.json");
    const sheet = readJson(file) as { title: string; revision: number };
    writeFileSync(
      file,
      JSON.stringify({ ...sheet, title: "Grace", revision: 3 }),
    );
    const [result] = rescoreRun(dir, folder);
    expect(result?.revision).toBe(3);
    const reading = result?.readings[0] as Reading;
    expect(reading.cost.title).toBe(1);
    expect(reading.seconds).toBeGreaterThanOrEqual(0);
    expect(existsSync(join(dir, folder, ID, "result.json"))).toBe(true);
  });
});

describe("summary", () => {
  it("names songs by sheet id, without titles or lyrics", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const { folder, results } = await runSetup({
      testSet: dir,
      setup: fake,
      reader: reader([new Error("refusal"), "{title: Amazing}\nAmazing grace"]),
      date: DATE,
    });
    const setup = readJson(join(dir, folder, "setup.json")) as SetupFile;
    const summary = summarize(folder, setup, results);
    expect(summary).toContain(`\`${ID}\``);
    expect(summary).toContain(`\`${OTHER_ID}\` | 100.0 | 100.0–100.0`);
    expect(summary).toContain("1 readings failed and are left out");
    expect(summary).toMatch(/\*\*Mean score \d+\.\d\*\*/);
    expect(summary).not.toMatch(/amazing|grace|wretch/i);
  });
});
