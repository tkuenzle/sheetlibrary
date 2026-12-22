import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { runnerImport } from "vite";

const [command, dataset, ...args] = process.argv.slice(2);
if (!dataset || !command)
  throw new Error(
    "Usage: audio-benchmark review|run <dataset> <sheet id>... or compare|rescore <dataset> <run ID>",
  );
const { module: cli } = await runnerImport<
  typeof import("./audio-benchmark/main")
>(fileURLToPath(new URL("./audio-benchmark/main.ts", import.meta.url)));
await cli.main(
  command,
  resolve(process.env.INIT_CWD ?? process.cwd(), dataset),
  args,
);
