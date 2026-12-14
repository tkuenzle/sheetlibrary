import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readPhotoAnswer } from "chordsheet";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LONG_EDGE } from "../../app/photos/shrink";
import {
  EndpointError,
  PRODUCTION_URL,
  type Reader,
  type Usage,
} from "./endpoint";
import {
  type FailedReading,
  type Reading,
  readJson,
  rescoreRun,
  runBenchmark,
  type RunFile,
  type SongResult,
} from "./run";
import { summarize } from "./summary";

// "Amazing Grace" (John Newton, 1779), in the public domain: the test set's
// songs are under copyright and stay out of this repo.
const SONG = `{title: Amazing Grace}
{start_of_verse: Verse 1}
[G]Amazing [G7]grace, how [C]sweet the [G]sound
That saved a wretch like [D]me
{end_of_verse}`;

const ID = "k3X9vQ2mLp7a";
const OTHER_ID = "Zq81mmNb0x_c";
const PREVIEW_URL = "https://pr-12-sheetlibrary-preview.example.workers.dev";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});

// A test set whose songs all expect SONG. Each has one photo, larger than
// the app sends.
async function testSet(ids = [ID]): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "photo-benchmark-"));
  dirs.push(dir);
  const photo = await sharp({
    create: { width: 3000, height: 2250, channels: 3, background: "white" },
  })
    .jpeg()
    .toBuffer();
  const { title, content } = readPhotoAnswer(SONG);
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

const USAGE: Usage = {
  model: "claude-opus-5-5",
  inputTokens: 4000,
  outputTokens: 1500,
  dollars: 0.046,
};

// A reader that answers with the given texts, read as the endpoint reads
// answers, or fails with the given errors, and with SONG after them.
function reader(
  answers: (string | Error)[] = [],
  usage: Usage = USAGE,
): Reader {
  let call = 0;
  return vi.fn(() => {
    const answer = answers[call++] ?? SONG;
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve({ answer: readPhotoAnswer(answer), usage });
  });
}

const DATE = "2026-12-01";

describe("run", () => {
  it("reads each song three times and writes the run", async () => {
    const dir = await testSet();
    const read = reader();
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: read,
      date: DATE,
    });
    expect(folder).toBe("runs/2026-12-01-production");
    expect(read).toHaveBeenCalledTimes(3);

    const [photos] = vi.mocked(read).mock.calls[0] ?? [];
    expect(photos).toHaveLength(1);
    expect(photos?.[0]?.type).toBe("image/jpeg");
    const size = await sharp(
      Buffer.from(await (photos?.[0] ?? new Blob()).arrayBuffer()),
    ).metadata();
    expect(size.width).toBe(LONG_EDGE);

    const root = join(dir, folder);
    expect(readJson(join(root, "run.json")) as RunFile).toMatchObject({
      url: PRODUCTION_URL,
      deployment: "production",
      variant: "photos",
      runsPerSong: 3,
      longEdge: LONG_EDGE,
    });
    expect(readdirSync(join(root, ID)).sort()).toEqual([
      "result.json",
      "sheet-1.json",
      "sheet-2.json",
      "sheet-3.json",
    ]);
    expect(readJson(join(root, ID, "sheet-1.json"))).toEqual(
      readPhotoAnswer(SONG),
    );
    const result = readJson(join(root, ID, "result.json")) as SongResult;
    expect(result).toEqual(results[0]);
    expect(result.readings[0]).toMatchObject({
      score: 100,
      model: "claude-opus-5-5",
      inputTokens: 4000,
      outputTokens: 1500,
      dollars: 0.046,
    });
  });

  it("names the run after the deployment", async () => {
    for (const [url, name] of [
      [PREVIEW_URL, "pr-12"],
      ["http://localhost:5173", "local"],
    ] as const) {
      const dir = await testSet();
      const { folder } = await runBenchmark({
        testSet: dir,
        url,
        reader: reader(),
        date: DATE,
      });
      expect(folder).toBe(`runs/2026-12-01-${name}`);
    }
  });

  it("keeps a failed reading with its error, and goes on", async () => {
    const dir = await testSet();
    const { results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader([new Error("401 Not allowed")]),
      date: DATE,
    });
    const readings = results[0]?.readings ?? [];
    expect(readings[0]).toEqual({
      run: 1,
      error: "401 Not allowed",
    } satisfies FailedReading);
    expect(readings).toHaveLength(3);
  });

  it("stops before the run when the key is refused", async () => {
    const dir = await testSet();
    const read = reader();
    await expect(
      runBenchmark({
        testSet: dir,
        url: PRODUCTION_URL,
        reader: read,
        checkKey: () => Promise.reject(new EndpointError(401, "Not allowed")),
        date: DATE,
      }),
    ).rejects.toThrow(`${PRODUCTION_URL} refused the key`);
    expect(read).not.toHaveBeenCalled();
    expect(existsSync(join(dir, "runs"))).toBe(false);
  });

  it("stops at a refused key during the run, keeping what it wrote", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const read = reader([
      SONG,
      SONG,
      SONG,
      new EndpointError(401, "Not allowed"),
    ]);
    await expect(
      runBenchmark({
        testSet: dir,
        url: PRODUCTION_URL,
        reader: read,
        checkKey: () => Promise.resolve(),
        date: DATE,
      }),
    ).rejects.toThrow(
      "refused the key. Set PHOTO_BENCHMARK_KEY to its benchmark key. The run so far is in runs/2026-12-01-production.",
    );
    expect(read).toHaveBeenCalledTimes(4);
    const root = join(dir, "runs/2026-12-01-production");
    const first = readJson(join(root, ID, "result.json")) as SongResult;
    expect(first.readings).toHaveLength(3);
    expect(existsSync(join(root, OTHER_ID, "result.json"))).toBe(false);
  });

  it("refuses to write over a run", async () => {
    const dir = await testSet();
    const options = {
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader(),
      date: DATE,
    };
    await runBenchmark(options);
    await expect(runBenchmark(options)).rejects.toThrow(/already exists/);
  });

  it("leaves out a song without the variant's photos", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const song = join(dir, "songs", "amazing-grace-0");
    mkdirSync(join(song, "prep-crop"));
    writeFileSync(
      join(song, "prep-crop", "01.jpg"),
      await sharp({
        create: { width: 100, height: 100, channels: 3, background: "white" },
      })
        .jpeg()
        .toBuffer(),
    );
    const log = vi.fn();
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader(),
      variant: "prep-crop",
      date: DATE,
      log,
    });
    expect(folder).toBe("runs/2026-12-01-production-prep-crop");
    expect(results.map((result) => result.id)).toEqual([ID]);
    expect(log).toHaveBeenCalledWith(
      "songs/amazing-grace-1: no photos in prep-crop/, left out",
    );
  });

  it("reads only the song given, into a folder of its own", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const read = reader();
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PREVIEW_URL,
      reader: read,
      song: OTHER_ID,
      date: DATE,
    });
    expect(folder).toBe(`runs/2026-12-01-pr-12-${OTHER_ID}`);
    expect(read).toHaveBeenCalledTimes(3);
    expect(results.map((result) => result.id)).toEqual([OTHER_ID]);
    const root = join(dir, folder);
    expect(readdirSync(root).sort()).toEqual([OTHER_ID, "run.json"]);
    expect(readJson(join(root, "run.json")) as RunFile).toMatchObject({
      song: OTHER_ID,
    });

    // The full run of the same day still has its own folder.
    const full = await runBenchmark({
      testSet: dir,
      url: PREVIEW_URL,
      reader: reader(),
      date: DATE,
    });
    expect(full.folder).toBe("runs/2026-12-01-pr-12");
    expect(readJson(join(dir, full.folder, "run.json"))).not.toHaveProperty(
      "song",
    );
  });

  it("stops at a sheet id no song has, before checking the key", async () => {
    const dir = await testSet();
    const read = reader();
    const checkKey = vi.fn(() => Promise.resolve());
    await expect(
      runBenchmark({
        testSet: dir,
        url: PRODUCTION_URL,
        reader: read,
        checkKey,
        song: OTHER_ID,
        date: DATE,
      }),
    ).rejects.toThrow(
      `No song with the sheet id ${OTHER_ID} has photos in photos/`,
    );
    expect(checkKey).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(existsSync(join(dir, "runs"))).toBe(false);
  });
});

describe("rescore", () => {
  it("gives the same results for an unchanged run", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader(["{title: Amazing}\nAmazing grace"]),
      date: DATE,
    });
    expect(rescoreRun(dir, folder)).toEqual(results);
  });

  it("scores against the expected sheet as it is now", async () => {
    const dir = await testSet();
    const { folder } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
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
    expect(reading.dollars).toBe(0.046);
    expect(existsSync(join(dir, folder, ID, "result.json"))).toBe(true);
  });
});

describe("summary", () => {
  it("names songs by sheet id, without titles or lyrics", async () => {
    const dir = await testSet([ID, OTHER_ID]);
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader([new Error("refusal"), "{title: Amazing}\nAmazing grace"]),
      date: DATE,
    });
    const run = readJson(join(dir, folder, "run.json")) as RunFile;
    const summary = summarize(folder, run, results);
    expect(summary).toContain("### production on photos");
    expect(summary).toContain("Answered by claude-opus-5-5 (5)");
    expect(summary).toContain(`\`${ID}\``);
    expect(summary).toContain(`\`${OTHER_ID}\` | 100.0 | 100.0–100.0`);
    expect(summary).toContain("1 readings failed and are left out");
    expect(summary).toMatch(/\*\*Mean score \d+\.\d\*\*/);
    expect(summary).not.toMatch(/amazing|grace|wretch/i);
  });

  it("says when readings have no known cost", async () => {
    const dir = await testSet();
    const { folder, results } = await runBenchmark({
      testSet: dir,
      url: PRODUCTION_URL,
      reader: reader([], { ...USAGE, model: "claude-other", dollars: null }),
      date: DATE,
    });
    const run = readJson(join(dir, folder, "run.json")) as RunFile;
    const summary = summarize(folder, run, results);
    expect(summary).toContain("3 readings have no known cost");
    expect(summary).toContain("| unknown |");
  });
});
