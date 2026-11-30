// Runs the photo benchmark: reads each song of the photo test set with a
// setup, three times, scores each answer against the song's expected sheet,
// and writes the run into the test set. Prints a summary in Markdown, for
// docs/photo-benchmark.md. See openspec/specs/photo-benchmark.
//
// Usage: pnpm --filter web photo-benchmark <test set> [--setup <name>] [--variant <folder>]
//        pnpm --filter web photo-benchmark <test set> --rescore runs/<run>
//
// <test set> is a checkout of the test set repo. --setup picks a setup from
// photo-benchmark/setups.ts, opus-5.5-low by default; "fake" tries a run
// without calling a model. --variant picks the folder of photos in each song,
// photos (as taken) by default. --rescore scores a saved run again, without
// calling the model.
//
// A setup that calls a model reads these from the environment, set for the
// benchmark only:
//   PHOTO_BENCHMARK_GATEWAY_URL     the AI gateway's Anthropic URL
//   PHOTO_BENCHMARK_GATEWAY_TOKEN   a gateway token of its own
//   PHOTO_BENCHMARK_ANTHROPIC_KEY   an API key of its own, with a spending cap
//
// Review and commit the run in the test set yourself.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { runnerImport } from "vite";

import type { SetupFile } from "./photo-benchmark/run";

const USAGE = `Usage: photo-benchmark <test set> [--setup <name>] [--variant <folder>]
       photo-benchmark <test set> --rescore runs/<run>`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    setup: { type: "string", default: "opus-5.5-low" },
    variant: { type: "string" },
    rescore: { type: "string" },
  },
});
const [testSetArg, ...rest] = positionals;
if (!testSetArg || rest.length > 0) {
  console.error(USAGE);
  process.exit(1);
}

// The request to Claude encodes photos with toBase64, which Workers have and
// Node 24 doesn't yet.
if (!("toBase64" in Uint8Array.prototype)) {
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    value(this: Uint8Array) {
      return Buffer.from(
        this.buffer,
        this.byteOffset,
        this.byteLength,
      ).toString("base64");
    },
  });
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
const { findSetup, SETUPS } = await load<
  typeof import("./photo-benchmark/setups")
>("photo-benchmark/setups.ts");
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

try {
  if (values.rescore !== undefined) {
    if (values.variant !== undefined) fail(USAGE);
    // Relative to the test set, as the run printed it.
    const folder = values.rescore.replace(/\/$/, "");
    const results = run.rescoreRun(testSet, folder, log);
    const setup = run.readJson(
      resolve(testSet, folder, "setup.json"),
    ) as SetupFile;
    console.log(summarize(folder, setup, results));
  } else {
    const setup = findSetup(values.setup);
    if (!setup) {
      fail(
        `No setup named ${values.setup}. Setups: ${SETUPS.map((s) => s.name).join(", ")}`,
      );
    }
    const env = (name: string) =>
      process.env[name] ?? fail(`Set ${name} to run ${setup.name}.`);
    const reader = setup.reader(
      setup.needsGateway
        ? {
            url: env("PHOTO_BENCHMARK_GATEWAY_URL"),
            token: env("PHOTO_BENCHMARK_GATEWAY_TOKEN"),
            anthropicKey: env("PHOTO_BENCHMARK_ANTHROPIC_KEY"),
          }
        : { url: "", token: "", anthropicKey: "" },
    );
    const date = new Date().toLocaleDateString("sv-SE");
    const { folder, results } = await run.runSetup({
      testSet,
      setup,
      reader,
      ...(values.variant === undefined ? {} : { variant: values.variant }),
      date,
      log,
    });
    log(`\nWrote ${folder} in the test set.\n`);
    const file = resolve(testSet, folder, "setup.json");
    const setupFile = run.readJson(file) as SetupFile;
    console.log(summarize(folder, setupFile, results));
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
