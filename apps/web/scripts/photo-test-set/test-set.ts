// Adds songs to the photo test set: a checkout of the private repo that holds
// real songbook photos and the sheet each song should give. scripts/
// photo-test-set.ts runs it. See openspec/specs/photo-test-set.
//
// songs/<slug>/expected.json  the sheet as stored when the song was added
// songs/<slug>/photos/01.heic the photos as taken, in page order
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join } from "node:path";

import { checkEnvelope, ID_ALPHABET, ID_LENGTH, type Sheet } from "chordsheet";

const SONGS = "songs";
const EXPECTED = "expected.json";
const PHOTOS = "photos";

export function isSheetId(id: string): boolean {
  if (id.length !== ID_LENGTH) return false;
  for (let i = 0; i < id.length; i++) {
    if (!ID_ALPHABET.includes(id.charAt(i))) return false;
  }
  return true;
}

// The one query the script sends: a sheet by its id. wrangler takes the query
// as text, so the id goes in only once it is a sheet id, whose characters
// can't end the string.
export function sheetQuery(id: string): string {
  if (!isSheetId(id)) throw new Error(`Not a sheet id: ${id}`);
  return `SELECT "id", "revision", "title", "artist", "content" FROM "sheet" WHERE "id" = '${id}'`;
}

interface SheetRow {
  id: string;
  revision: number;
  title: string;
  artist: string | null;
  content: string;
}

// Reads what `wrangler d1 execute --json` prints for sheetQuery: the sheet as
// the app reads it, unchecked, or null when no sheet has that id.
export function sheetFromOutput(output: string): unknown {
  const [result] = JSON.parse(output) as { results: SheetRow[] }[];
  const row = result?.results[0];
  if (!row) return null;
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    ...(row.artist === null ? {} : { artist: row.artist }),
    content: JSON.parse(row.content) as unknown,
  };
}

// Characters that can't be seen, Unicode's format characters: a soft hyphen,
// a zero-width space, a direction mark. In a sheet they make a word differ
// from what a model reads off the page.
const HIDDEN = /\p{Cf}/gu;

const HIDDEN_NAMES: Record<string, string> = {
  "\u00ad": "soft hyphen",
  "\u200b": "zero-width space",
  "\u200c": "zero-width non-joiner",
  "\u200d": "zero-width joiner",
  "\u200e": "left-to-right mark",
  "\u200f": "right-to-left mark",
  "\u2060": "word joiner",
  "\ufeff": "byte order mark",
};

// Letters from another script inside a word with Latin letters, such as a
// Cyrillic е in "Wäärеd": they look like Latin letters but make the word
// differ too. A word fully in another script is left alone.
const WORD = /[\p{L}\p{M}]+/gu;
const LATIN = /\p{Script=Latin}/u;
const OTHER_LETTER = /[^\P{L}\p{Script=Latin}]/gu;

function codeOf(char: string): string {
  const hex = (char.codePointAt(0) ?? 0).toString(16).toUpperCase();
  return `U+${hex.padStart(4, "0")}`;
}

function hiddenName(char: string): string {
  const name = HIDDEN_NAMES[char];
  return name ? `${name}, ${codeOf(char)}` : codeOf(char);
}

function scriptOf(char: string): string {
  if (/\p{Script=Cyrillic}/u.test(char)) return "Cyrillic";
  if (/\p{Script=Greek}/u.test(char)) return "Greek";
  return "non-Latin";
}

// The text with each hidden or look-alike character shown by name, or
// undefined when it has none.
function marked(text: string): string | undefined {
  const shown = text
    .replace(WORD, (word) =>
      LATIN.test(word)
        ? word.replace(
            OTHER_LETTER,
            (char) => `{${scriptOf(char)} ${char}, ${codeOf(char)}}`,
          )
        : word,
    )
    .replace(HIDDEN, (char) => `{${hiddenName(char)}}`);
  return shown === text ? undefined : shown;
}

// A part of a sheet with hidden or look-alike characters: where it is, and
// its text with each one shown by name, such as
// "gröösch{soft hyphen, U+00AD}te" or "Wäär{Cyrillic е, U+0435}d".
export interface HiddenCharacters {
  where: string;
  shown: string;
}

// Finds hidden and look-alike characters in the title, the artist, the
// section labels and the lyrics.
export function hiddenCharacters(sheet: Sheet): HiddenCharacters[] {
  const parts: [string, string | undefined][] = [
    ["title", sheet.title],
    ["artist", sheet.artist],
  ];
  sheet.content.sections.forEach((section, s) => {
    const name = `section ${String(s + 1)}`;
    parts.push([`${name} label`, section.label]);
    section.lines.forEach((line, l) => {
      parts.push([`${name}, line ${String(l + 1)}`, line.text]);
    });
  });
  return parts.flatMap(([where, text]) => {
    const shown = text === undefined ? undefined : marked(text);
    return shown === undefined ? [] : [{ where, shown }];
  });
}

// A folder name from a title: "Drüü Könige" gives "druu-konige".
export function slugOf(title: string): string {
  const slug = title
    .replace(HIDDEN, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "song";
}

// The folder of the song with this sheet id, found by its expected sheet, so a
// changed title still finds it.
export function findSong(testSet: string, id: string): string | undefined {
  const songs = join(testSet, SONGS);
  if (!existsSync(songs)) return undefined;
  return readdirSync(songs).find((name) => {
    const file = join(songs, name, EXPECTED);
    if (name.startsWith(".") || !existsSync(file)) return false;
    const sheet = JSON.parse(readFileSync(file, "utf8")) as { id?: unknown };
    return sheet.id === id;
  });
}

// A folder for a new song: its slug, or with the start of its id if another
// song has that slug.
function newFolder(testSet: string, sheet: Sheet): string {
  const slug = slugOf(sheet.title);
  for (const name of [slug, `${slug}-${sheet.id.slice(0, 4)}`]) {
    if (!existsSync(join(testSet, SONGS, name))) return name;
  }
  return `${slug}-${sheet.id}`;
}

// The photos' names in the song's folder: their page number and their
// extension in lowercase, which the LFS rules expect.
export function photoNames(photos: string[]): string[] {
  return photos.map(
    (photo, i) =>
      `${String(i + 1).padStart(2, "0")}${extname(photo).toLowerCase()}`,
  );
}

// Throws unless git would store each path, relative to the test set, with
// Git LFS: a rule must match it, and Git LFS must be set up, or git stores
// the file as it is.
export function checkLfs(testSet: string, paths: string[]): void {
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", testSet, ...args], { encoding: "utf8" });
  let filter = "";
  try {
    filter = git("config", "--get", "filter.lfs.process");
  } catch {
    // Exits with 1 when the setting is missing.
  }
  if (!filter.trim()) {
    throw new Error("Git LFS isn't set up. Run `git lfs install` first.");
  }
  const fields = git("check-attr", "-z", "filter", "--", ...paths).split("\0");
  const without: string[] = [];
  for (let i = 0; i + 2 < fields.length; i += 3) {
    if (fields[i + 2] !== "lfs") without.push(fields[i] ?? "");
  }
  if (without.length > 0) {
    throw new Error(
      `The test set doesn't store these with Git LFS: ${without.join(", ")}`,
    );
  }
}

// A song in a batch folder: its sheet id and its photos in page order, or
// why the entry can't be added.
export type BatchEntry =
  | { name: string; id: string; photos: string[] }
  | { name: string; error: string };

// Numbers in names compare as numbers, so page2 comes before page10.
function byName(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true });
}

// Reads a folder that holds one folder per sheet id, each with that song's
// photos. Hidden files, such as .DS_Store, are skipped.
export function readBatch(folder: string): BatchEntry[] {
  const visible = (name: string) => !name.startsWith(".");
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => visible(entry.name))
    .sort((a, b) => byName(a.name, b.name))
    .map((entry): BatchEntry => {
      const { name } = entry;
      if (!entry.isDirectory()) return { name, error: "Not a folder" };
      if (!isSheetId(name)) return { name, error: "Not a sheet id" };
      const dir = join(folder, name);
      const photos = readdirSync(dir)
        .filter(visible)
        .sort(byName)
        .map((photo) => join(dir, photo));
      if (photos.length === 0) return { name, error: "No photos" };
      return { name, id: name, photos };
    });
}

export interface AddedSong {
  folder: string;
  sheet: Sheet;
  photos: string[];
  replaced: boolean;
}

// Adds the song, or replaces its expected sheet and photos if it is in the
// test set already. Checks everything before it writes, and swaps the new
// folder in at the end, so a failure leaves the song as it was.
export function addSong(
  testSet: string,
  value: unknown,
  photos: string[],
): AddedSong {
  const problems = checkEnvelope(value);
  if (problems.length > 0) {
    const lines = problems.map(
      (p) => `- ${p.field ? `${p.field}: ` : ""}${p.message}`,
    );
    throw new Error(`The sheet isn't valid:\n${lines.join("\n")}`);
  }
  const sheet = value as Sheet;
  if (photos.length === 0) {
    throw new Error("Give the song's photos, in page order.");
  }
  for (const photo of photos) {
    if (!statSync(photo, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Not a file: ${photo}`);
    }
  }
  const existing = findSong(testSet, sheet.id);
  const folder = existing ?? newFolder(testSet, sheet);
  const names = photoNames(photos);
  checkLfs(
    testSet,
    names.map((name) => `${SONGS}/${folder}/${PHOTOS}/${name}`),
  );

  const songs = join(testSet, SONGS);
  const target = join(songs, folder);
  const staged = join(songs, `.${folder}.new`);
  const old = join(songs, `.${folder}.old`);
  rmSync(staged, { recursive: true, force: true });
  try {
    mkdirSync(join(staged, PHOTOS), { recursive: true });
    writeFileSync(
      join(staged, EXPECTED),
      `${JSON.stringify(sheet, null, 2)}\n`,
    );
    names.forEach((name, i) => {
      copyFileSync(photos[i] ?? "", join(staged, PHOTOS, name));
    });
  } catch (error) {
    rmSync(staged, { recursive: true, force: true });
    throw error;
  }
  if (existing) {
    rmSync(old, { recursive: true, force: true });
    renameSync(target, old);
    renameSync(staged, target);
    // Anything else in the folder, such as prepared photos (#110), stays.
    for (const name of readdirSync(old)) {
      if (name !== EXPECTED && name !== PHOTOS) {
        renameSync(join(old, name), join(target, name));
      }
    }
    rmSync(old, { recursive: true });
  } else {
    renameSync(staged, target);
  }
  return { folder, sheet, photos: names, replaced: existing !== undefined };
}
