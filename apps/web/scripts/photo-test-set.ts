// Adds a song to the photo test set, the private repo of real songbook photos
// and the sheet each song should give, or replaces its expected sheet and
// photos if it is there already. See openspec/specs/photo-test-set.
//
// Usage: pnpm --filter web photo-test-set [--local] <test set> <sheet id> <photo>...
//
// <test set> is a checkout of the test set repo, and the photos are given in
// page order. The sheet is read from the production database with your
// wrangler login, or from the local one with --local. Review and commit the
// result in the test set yourself.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { runnerImport } from "vite";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { local: { type: "boolean", default: false } },
});
const [testSetArg, id, ...photoArgs] = positionals;
if (!testSetArg || !id || photoArgs.length === 0) {
  console.error(
    "Usage: photo-test-set [--local] <test set> <sheet id> <photo>...",
  );
  process.exit(1);
}

// pnpm runs the script in apps/web. Paths are taken from where it was started.
const cwd = process.env.INIT_CWD ?? process.cwd();
const testSet = resolve(cwd, testSetArg);
const photos = photoArgs.map((photo) => resolve(cwd, photo));

// Through Vite, since the chordsheet package can't be loaded by Node itself.
type TestSet = typeof import("./photo-test-set/test-set");
const { module } = await runnerImport<TestSet>(
  fileURLToPath(new URL("photo-test-set/test-set.ts", import.meta.url)),
);

try {
  const query = module.sheetQuery(id);
  // The top level of wrangler.jsonc is production. CLOUDFLARE_ENV would pick
  // the preview instead.
  const env = { ...process.env };
  delete env.CLOUDFLARE_ENV;
  const output = execFileSync(
    "wrangler",
    [
      "d1",
      "execute",
      "DB",
      values.local ? "--local" : "--remote",
      "--json",
      "--command",
      query,
      "--config",
      "wrangler.jsonc",
    ],
    {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      encoding: "utf8",
      env,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const sheet = module.sheetFromOutput(output);
  if (sheet === null) throw new Error(`No sheet has the id ${id}`);
  const added = module.addSong(testSet, sheet, photos);
  console.log(
    `${added.replaced ? "Replaced" : "Added"} songs/${added.folder}: "${added.sheet.title}" at revision ${String(added.sheet.revision)}, with ${String(added.photos.length)} ${added.photos.length === 1 ? "photo" : "photos"}.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
