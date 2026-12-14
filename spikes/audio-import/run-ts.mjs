// Loads a .ts file through apps/web's Vite, as the repo's own scripts run. Throwaway.
// usage: node run-ts.mjs <file.ts> <exported function> [args ...]
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const web = fileURLToPath(new URL("../../apps/web", import.meta.url));
const { runnerImport } = await import(
  resolve(web, "node_modules/vite/dist/node/index.js")
);
const [file, fn, ...args] = process.argv.slice(2);
const { module } = await runnerImport(resolve(file), {
  root: web,
  logLevel: "error",
});
await module[fn](...args);
