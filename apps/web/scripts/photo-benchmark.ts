// Runs the photo benchmark: sends each song of the photo test set to a
// deployment's benchmark endpoint, three times, scores each sheet it gets
// back against the song's expected sheet, and writes the run into the test
// set. Prints a summary in Markdown, for docs/photo-benchmark.md. See
// openspec/specs/photo-benchmark.
//
// Usage: pnpm --filter web photo-benchmark <test set> [--url <deployment>] [--variant <folder>] [--song <sheet id>]
//        pnpm --filter web photo-benchmark <test set> --rescore runs/<run>
//
// <test set> is a checkout of the test set repo. --url picks the deployment,
// https://sheetlibrary.com by default; give a pull request's preview URL or
// http://localhost:5173 for local dev. Set PHOTO_BENCHMARK_KEY to that
// deployment's benchmark key (`just benchmark-key`, or .dev.vars for local
// dev). --variant picks the folder of photos in each song, photos (as taken)
// by default. --song reads only the song with that sheet id, as a quick check
// before a full run, into a run folder of its own. --rescore scores a saved
// run again from its saved sheets, without calling the endpoint. A key the
// deployment refuses stops the run, before it starts or as soon as it is
// refused.
//
// Review and commit the run in the test set yourself.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { runnerImport } from "vite";

import type { RunFile } from "./photo-benchmark/run";

const USAGE = `Usage: photo-benchmark <test set> [--url <deployment>] [--variant <folder>] [--song <sheet id>]
       photo-benchmark <test set> --rescore runs/<run>`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "string" },
    variant: { type: "string" },
    song: { type: "string" },
    rescore: { type: "string" },
  },
});
const [testSetArg, ...rest] = positionals;
if (!testSetArg || rest.length > 0) {
  console.error(USAGE);
  process.exit(1);
}

// pnpm runs the script in apps/web. Paths are taken from where it was started.
const cwd = process.env.INIT_CWD ?? process.cwd();
const testSet = resolve(cwd, testSetArg);

// Through Vite, since the chordsheet package can't be loaded by Node itself.
async function load<T>(path: string): Promise<T> {
  const { module } = await runnerImport<T>(
    fileURLToPath(new URL(path, import.meta.url)),
  );
  return module;
}
const run = await load<typeof import("./photo-benchmark/run")>(
  "photo-benchmark/run.ts",
);
const { checkKey, endpointReader, PRODUCTION_URL } = await load<
  typeof import("./photo-benchmark/endpoint")
>("photo-benchmark/endpoint.ts");
const { summarize } = await load<typeof import("./photo-benchmark/summary")>(
  "photo-benchmark/summary.ts",
);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const log = (message: string) => {
  console.error(message);
};

function readRunFile(folder: string): RunFile {
  return run.readJson(resolve(testSet, folder, "run.json")) as RunFile;
}

try {
  if (values.rescore !== undefined) {
    if (
      values.variant !== undefined ||
      values.url !== undefined ||
      values.song !== undefined
    ) {
      fail(USAGE);
    }
    // Relative to the test set, as the run printed it.
    const folder = values.rescore.replace(/\/$/, "");
    const results = run.rescoreRun(testSet, folder, log);
    console.log(summarize(folder, readRunFile(folder), results));
  } else {
    const url = values.url ?? PRODUCTION_URL;
    const key = process.env.PHOTO_BENCHMARK_KEY;
    if (!key) fail(`Set PHOTO_BENCHMARK_KEY to the benchmark key of ${url}.`);
    const { folder, results } = await run.runBenchmark({
      testSet,
      url,
      reader: endpointReader(url, key),
      checkKey: () => checkKey(url, key),
      ...(values.variant === undefined ? {} : { variant: values.variant }),
      ...(values.song === undefined ? {} : { song: values.song }),
      date: new Date().toLocaleDateString("sv-SE"),
      log,
    });
    log(`\nWrote ${folder} in the test set.\n`);
    console.log(summarize(folder, readRunFile(folder), results));
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
