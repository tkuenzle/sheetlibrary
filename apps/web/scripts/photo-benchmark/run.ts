// Runs a setup over the photo test set: reads each song's photos a few
// times, scores each answer against the song's expected sheet, and writes
// the answers and results into the test set. See
// openspec/specs/photo-benchmark.
//
// runs/<date>-<setup>[-<variant>]/
//   setup.json            the setup, the photo size, the prompt's hash, the costs
//   <sheet id>/
//     answer-1.txt …      the raw answers
//     result.json         per reading: score, costs, tokens, dollars, seconds
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { extname, join } from "node:path";

import {
  checkEnvelope,
  PHOTO_ANSWER_PROMPT,
  readPhotoAnswer,
  type Sheet,
} from "chordsheet";

import { JPEG_QUALITY, LONG_EDGE, shrinkPhoto } from "../../app/photos/shrink";
import { nodeImageTools } from "./node-image-tools";
import { COSTS, type Score, scoreAnswer } from "./score";
import { dollars, type Reader, type Setup } from "./setups";

export const RUNS_PER_SONG = 3;
// The folder of photos as taken. Prepared photos (#110) are in folders next
// to it.
export const RAW_PHOTOS = "photos";
// Longer than the slowest song in the spike, 2 minutes, by far.
const READING_TIMEOUT_MS = 10 * 60 * 1000;

export interface SetupFile {
  setup: string;
  model: string;
  settings: Record<string, string>;
  prices: Setup["prices"];
  variant: string;
  runsPerSong: number;
  longEdge: number;
  jpegQuality: number;
  promptHash: string;
  costs: typeof COSTS;
}

export interface Reading extends Score {
  run: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
  dollars: number;
  seconds: number;
}

// A reading that failed, such as a refusal. It has no score.
export interface FailedReading {
  run: number;
  error: string;
}

export interface SongResult {
  id: string;
  revision: number;
  folder: string;
  readings: (Reading | FailedReading)[];
}

export function isFailed(
  reading: Reading | FailedReading,
): reading is FailedReading {
  return "error" in reading;
}

const visible = (name: string) => !name.startsWith(".");

// Page 2 before page 10.
const byName = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true });

interface Song {
  folder: string;
  sheet: Sheet;
  photos: string[];
}

// The songs of the test set that have the variant's photos, in folder
// order. A song without them is reported and left out.
export function readSongs(
  testSet: string,
  variant: string,
  warn: (message: string) => void,
): Song[] {
  const songs = join(testSet, "songs");
  return readdirSync(songs)
    .filter(visible)
    .sort(byName)
    .flatMap((folder) => {
      const expected = join(songs, folder, "expected.json");
      if (!existsSync(expected)) return [];
      const sheet = JSON.parse(readFileSync(expected, "utf8")) as unknown;
      const problems = checkEnvelope(sheet);
      if (problems.length > 0) {
        warn(`songs/${folder}: expected.json is not a valid sheet`);
        return [];
      }
      const photoFolder = join(songs, folder, variant);
      const photos = existsSync(photoFolder)
        ? readdirSync(photoFolder).filter(visible).sort(byName)
        : [];
      if (photos.length === 0) {
        warn(`songs/${folder}: no photos in ${variant}/, left out`);
        return [];
      }
      return [
        {
          folder,
          sheet: sheet as Sheet,
          photos: photos.map((photo) => join(photoFolder, photo)),
        },
      ];
    });
}

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".heic": "image/heic",
};

// The photos as the app sends them: shrunk, upright, as JPEGs.
async function shrunkPhotos(paths: string[]): Promise<File[]> {
  return Promise.all(
    paths.map(async (path, index) => {
      const type = TYPES[extname(path).toLowerCase()] ?? "";
      const shrunk = await shrinkPhoto(
        new Blob([readFileSync(path)], { type }),
        nodeImageTools,
      );
      if (!shrunk) throw new Error(`The photo ${path} couldn't be read`);
      const name = `${String(index + 1).padStart(2, "0")}.jpg`;
      return new File([shrunk], name, { type: "image/jpeg" });
    }),
  );
}

export function runFolder(date: string, setup: string, variant: string) {
  const name = [date, setup, ...(variant === RAW_PHOTOS ? [] : [variant])];
  return join("runs", name.join("-"));
}

// Scores an answer against the song's expected sheet.
function scoreText(sheet: Sheet, text: string): Score {
  return scoreAnswer(sheet, readPhotoAnswer(text));
}

export interface RunOptions {
  testSet: string;
  setup: Setup;
  reader: Reader;
  variant?: string;
  date: string;
  log?: (message: string) => void;
}

// Runs a setup and writes the run into the test set. Returns the run's
// folder, relative to the test set. Refuses to write over a run.
export async function runSetup({
  testSet,
  setup,
  reader,
  variant = RAW_PHOTOS,
  date,
  log = () => undefined,
}: RunOptions): Promise<{ folder: string; results: SongResult[] }> {
  const folder = runFolder(date, setup.name, variant);
  const root = join(testSet, folder);
  if (existsSync(root)) {
    throw new Error(`${folder} already exists. Remove it to run again.`);
  }
  const songs = readSongs(testSet, variant, log);
  if (songs.length === 0) throw new Error(`No song has photos in ${variant}/`);
  mkdirSync(root, { recursive: true });
  const setupFile: SetupFile = {
    setup: setup.name,
    model: setup.model,
    settings: setup.settings,
    prices: setup.prices,
    variant,
    runsPerSong: RUNS_PER_SONG,
    longEdge: LONG_EDGE,
    jpegQuality: JPEG_QUALITY,
    promptHash: createHash("sha256").update(PHOTO_ANSWER_PROMPT).digest("hex"),
    costs: COSTS,
  };
  writeJson(join(root, "setup.json"), setupFile);

  const results: SongResult[] = [];
  for (const song of songs) {
    const photos = await shrunkPhotos(song.photos);
    const songRoot = join(root, song.sheet.id);
    mkdirSync(songRoot);
    const result: SongResult = {
      id: song.sheet.id,
      revision: song.sheet.revision,
      folder: song.folder,
      readings: [],
    };
    for (let run = 1; run <= RUNS_PER_SONG; run++) {
      const started = performance.now();
      try {
        const reading = await reader(
          photos,
          AbortSignal.timeout(READING_TIMEOUT_MS),
        );
        const seconds = (performance.now() - started) / 1000;
        writeFileSync(
          join(songRoot, `answer-${String(run)}.txt`),
          reading.text,
        );
        const score = scoreText(song.sheet, reading.text);
        result.readings.push({
          run,
          model: reading.model,
          inputTokens: reading.inputTokens,
          outputTokens: reading.outputTokens,
          dollars: dollars(setup, reading),
          seconds,
          ...score,
        });
        log(
          `${song.sheet.id} ${String(run)}/${String(RUNS_PER_SONG)}: ${score.score.toFixed(1)} in ${seconds.toFixed(0)} s`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        result.readings.push({ run, error: message });
        log(
          `${song.sheet.id} ${String(run)}/${String(RUNS_PER_SONG)}: failed, ${message}`,
        );
      }
      writeJson(join(songRoot, "result.json"), result);
    }
    results.push(result);
  }
  return { folder, results };
}

// Scores a saved run again with the current scoring and expected sheets,
// without calling the model. Tokens, dollars and seconds stay as they were.
export function rescoreRun(
  testSet: string,
  folder: string,
  log: (message: string) => void = () => undefined,
): SongResult[] {
  const root = join(testSet, folder);
  const setup = readJson(join(root, "setup.json")) as SetupFile;
  const songs = new Map(
    readSongs(testSet, setup.variant, log).map((song) => [song.sheet.id, song]),
  );
  return readResults(root).map((result) => {
    const song = songs.get(result.id);
    if (!song) {
      log(`${result.id}: no longer in the test set, left as it was`);
      return result;
    }
    const rescored: SongResult = {
      ...result,
      revision: song.sheet.revision,
      folder: song.folder,
      readings: result.readings.map((reading) => {
        if (isFailed(reading)) return reading;
        const text = readFileSync(
          join(root, result.id, `answer-${String(reading.run)}.txt`),
          "utf8",
        );
        return { ...reading, ...scoreText(song.sheet, text) };
      }),
    };
    writeJson(join(root, result.id, "result.json"), rescored);
    return rescored;
  });
}

// The results of a saved run, in the order of the songs' folders, as the
// run read them.
export function readResults(root: string): SongResult[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .flatMap((entry) => {
      const file = join(root, entry.name, "result.json");
      return existsSync(file) ? [readJson(file) as SongResult] : [];
    })
    .sort((a, b) => byName(a.folder, b.folder));
}

export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function writeJson(file: string, value: unknown) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}
