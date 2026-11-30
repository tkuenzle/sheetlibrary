// Adds songs to the photo test set, the private repo of real songbook photos
// and the sheet each song should give. A song that is there already gets its
// expected sheet and photos replaced. See openspec/specs/photo-test-set.
//
// Usage: pnpm --filter web photo-test-set [--local] <test set> <sheet id> <photo>...
//        pnpm --filter web photo-test-set [--local] <test set> --batch <folder>
//
// <test set> is a checkout of the test set repo. Give the photos in page
// order. With --batch, <folder> holds one folder per sheet id, each with that
// song's photos, put in page order by name (page2 before page10). The sheets
// are read from the production database with your wrangler login, or from the
// local one with --local. Review and commit the result in the test set
// yourself.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { runnerImport } from "vite";

const USAGE = `Usage: photo-test-set [--local] <test set> <sheet id> <photo>...
       photo-test-set [--local] <test set> --batch <folder>`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    local: { type: "boolean", default: false },
    batch: { type: "string" },
  },
});
const [testSetArg, id, ...photoArgs] = positionals;
const single = values.batch === undefined;
if (
  !testSetArg ||
  (single ? !id || photoArgs.length === 0 : id !== undefined)
) {
  console.error(USAGE);
  process.exit(1);
}

// pnpm runs the script in apps/web. Paths are taken from where it was started.
const cwd = process.env.INIT_CWD ?? process.cwd();
const testSet = resolve(cwd, testSetArg);

// Through Vite, since the chordsheet package can't be loaded by Node itself.
type TestSet = typeof import("./photo-test-set/test-set");
const { module } = await runnerImport<TestSet>(
  fileURLToPath(new URL("photo-test-set/test-set.ts", import.meta.url)),
);

// Reads the sheet from the database and adds the song, and says what it did.
// Returns warnings about hidden or look-alike characters in the sheet, which is added as it
// is stored: fix them in the library and add the song again.
function add(sheetId: string, photos: string[]): string[] {
  const query = module.sheetQuery(sheetId);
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
  if (sheet === null) throw new Error(`No sheet has the id ${sheetId}`);
  const added = module.addSong(testSet, sheet, photos);
  const count = added.photos.length;
  console.log(
    `${added.replaced ? "Replaced" : "Added"} songs/${added.folder}: "${added.sheet.title}" at revision ${String(added.sheet.revision)}, with ${String(count)} ${count === 1 ? "photo" : "photos"}.`,
  );
  const warnings = module
    .hiddenCharacters(added.sheet)
    .map(({ where, shown }) => `songs/${added.folder}, ${where}: ${shown}`);
  for (const warning of warnings)
    console.warn(`  Hidden or look-alike character in ${warning}`);
  return warnings;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

if (single) {
  try {
    add(
      id ?? "",
      photoArgs.map((photo) => resolve(cwd, photo)),
    );
  } catch (error) {
    console.error(message(error));
    process.exit(1);
  }
} else {
  const failed: string[] = [];
  const warnings: string[] = [];
  let entries: ReturnType<TestSet["readBatch"]> = [];
  try {
    entries = module.readBatch(resolve(cwd, values.batch ?? ""));
  } catch (error) {
    console.error(message(error));
    process.exit(1);
  }
  for (const entry of entries) {
    try {
      if ("error" in entry) throw new Error(entry.error);
      warnings.push(...add(entry.id, entry.photos));
    } catch (error) {
      console.error(`${entry.name}: ${message(error)}`);
      failed.push(entry.name);
    }
  }
  const done = entries.length - failed.length;
  console.log(
    `\n${String(done)} of ${String(entries.length)} songs added or replaced.`,
  );
  if (warnings.length > 0) {
    console.warn("\nHidden or look-alike characters, to fix in the library:");
    for (const warning of warnings) console.warn(`  ${warning}`);
  }
  if (failed.length > 0) {
    console.error(`Not added: ${failed.join(", ")}`);
    process.exit(1);
  }
}
