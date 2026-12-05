// Runs the photo test set through a deployment's benchmark endpoint: reads
// each song's photos a few times, scores each sheet it gets back against the
// song's expected sheet, and writes the sheets and results into the test
// set. See openspec/specs/photo-benchmark.
//
// runs/<date>-<deployment>[-<variant>][-<sheet id>]/
//   run.json              the URL, the photo variant and size, the costs, and
//                         the song, for a run of one song
//   <sheet id>/
//     sheet-1.json …      the sheets the endpoint returned
//     result.json         per reading: score, model, tokens, dollars, seconds
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { extname, join } from "node:path";

import { checkEnvelope, type PhotoAnswer, type Sheet } from "chordsheet";

import { JPEG_QUALITY, LONG_EDGE, shrinkPhoto } from "../../app/photos/shrink";
import { nodeImageTools } from "./node-image-tools";
import { deploymentName, EndpointError, type Reader } from "./endpoint";
import { COSTS, type Score, scoreAnswer } from "./score";

export const RUNS_PER_SONG = 3;
// The folder of photos as taken. Prepared photos (#110) are in folders next
// to it.
export const RAW_PHOTOS = "photos";
// Longer than the slowest song in the spike, 2 minutes, by far.
const READING_TIMEOUT_MS = 10 * 60 * 1000;

export interface RunFile {
  url: string;
  deployment: string;
  variant: string;
  runsPerSong: number;
  longEdge: number;
  jpegQuality: number;
  costs: typeof COSTS;
  // The sheet id of the only song read, for a run of one song.
  song?: string;
}

export interface Reading extends Score {
  run: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
  // Null when the endpoint doesn't know the model's price.
  dollars: number | null;
  seconds: number;
}

// A reading that failed, such as a refusal or a 401. It has no score.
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

// An error that stops the run, for a key the deployment refused.
function refused(error: unknown, url: string): Error | undefined {
  if (!(error instanceof EndpointError) || error.status !== 401) {
    return undefined;
  }
  return new Error(
    `${url} refused the key. Set PHOTO_BENCHMARK_KEY to its benchmark key.`,
    { cause: error },
  );
}

export function runFolder(
  date: string,
  deployment: string,
  variant: string,
  song?: string,
) {
  const name = [
    date,
    deployment,
    ...(variant === RAW_PHOTOS ? [] : [variant]),
    ...(song === undefined ? [] : [song]),
  ];
  return join("runs", name.join("-"));
}

function sheetFile(songRoot: string, run: number) {
  return join(songRoot, `sheet-${String(run)}.json`);
}

export interface RunOptions {
  testSet: string;
  // The deployment the reader reads through.
  url: string;
  reader: Reader;
  // Checks the key before the run starts, and throws when it's refused.
  checkKey?: () => Promise<void>;
  variant?: string;
  // The sheet id of the only song to read. All songs when missing.
  song?: string;
  date: string;
  log?: (message: string) => void;
}

// Runs the test set through a deployment and writes the run into the test
// set. Returns the run's folder, relative to the test set. Refuses to write
// over a run. Stops at a refused key: before the run, writing nothing, or
// during it, keeping what it wrote. A run of one song has its own folder, so
// it doesn't block a full run of the same day.
export async function runBenchmark({
  testSet,
  url,
  reader,
  checkKey,
  variant = RAW_PHOTOS,
  song,
  date,
  log = () => undefined,
}: RunOptions): Promise<{ folder: string; results: SongResult[] }> {
  const deployment = deploymentName(url);
  const folder = runFolder(date, deployment, variant, song);
  const root = join(testSet, folder);
  if (existsSync(root)) {
    throw new Error(`${folder} already exists. Remove it to run again.`);
  }
  const songs = readSongs(testSet, variant, log).filter(
    ({ sheet }) => song === undefined || sheet.id === song,
  );
  if (songs.length === 0) {
    throw new Error(
      song === undefined
        ? `No song has photos in ${variant}/`
        : `No song with the sheet id ${song} has photos in ${variant}/`,
    );
  }
  await checkKey?.().catch((error: unknown) => {
    throw refused(error, url) ?? error;
  });
  mkdirSync(root, { recursive: true });
  const runFile: RunFile = {
    url,
    deployment,
    variant,
    runsPerSong: RUNS_PER_SONG,
    longEdge: LONG_EDGE,
    jpegQuality: JPEG_QUALITY,
    costs: COSTS,
    ...(song === undefined ? {} : { song }),
  };
  writeJson(join(root, "run.json"), runFile);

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
        const { answer, usage } = await reader(
          photos,
          AbortSignal.timeout(READING_TIMEOUT_MS),
        );
        const seconds = (performance.now() - started) / 1000;
        writeJson(sheetFile(songRoot, run), answer);
        const score = scoreAnswer(song.sheet, answer);
        result.readings.push({
          run,
          model: usage.model,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          dollars: usage.dollars,
          seconds,
          ...score,
        });
        log(
          `${song.sheet.id} ${String(run)}/${String(RUNS_PER_SONG)}: ${score.score.toFixed(1)} in ${seconds.toFixed(0)} s`,
        );
      } catch (error) {
        const stop = refused(error, url);
        if (stop) {
          if (result.readings.length > 0) {
            writeJson(join(songRoot, "result.json"), result);
          }
          throw new Error(`${stop.message} The run so far is in ${folder}.`, {
            cause: error,
          });
        }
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

// Scores a saved run again from its saved sheets, with the current scoring
// and expected sheets, without calling the endpoint. Tokens, dollars and
// seconds stay as they were.
export function rescoreRun(
  testSet: string,
  folder: string,
  log: (message: string) => void = () => undefined,
): SongResult[] {
  const root = join(testSet, folder);
  const run = readJson(join(root, "run.json")) as RunFile;
  const songs = new Map(
    readSongs(testSet, run.variant, log).map((song) => [song.sheet.id, song]),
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
        const answer = readJson(
          sheetFile(join(root, result.id), reading.run),
        ) as PhotoAnswer;
        return { ...reading, ...scoreAnswer(song.sheet, answer) };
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
