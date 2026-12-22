import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { Sheet } from "chordsheet";
import {
  checkReference,
  type Reference,
  seed,
} from "../../harness/audio-model";
import { isSheetId } from "../photo-test-set/test-set";

export function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

export function write(path: string, data: unknown) {
  writeFileSync(`${path}.tmp`, JSON.stringify(data, null, 2) + "\n", {
    mode: 0o600,
  });
  renameSync(`${path}.tmp`, path);
}

export function song(root: string, id: string) {
  if (!isSheetId(id)) throw new Error("Invalid sheet ID");
  const directory = join(root, "audio", "references", id);
  const file = join(directory, "reference.json");
  const songs = join(root, "songs");
  // Only use directory names discovered in the private checkout.
  const source = readdirSync(songs).find((name) => {
    const path = join(songs, name, "expected.json");
    return existsSync(path) && (read(path) as Sheet).id === id;
  });
  if (!source) throw new Error(`No printed sheet for ${id}`);
  const printed = join(songs, source, "expected.json");
  return {
    directory,
    mp3: join(songs, source, "song.mp3"),
    load() {
      return checkReference(read(file) as Reference, id);
    },
    save(ref: Reference) {
      checkReference(ref, id);
      if (existsSync(file) && this.load().set !== ref.set) {
        throw new Error("Cannot move a recording between sets");
      }
      mkdirSync(directory, { recursive: true });
      write(file, ref);
    },
    prepare(set: Reference["set"]) {
      if (!existsSync(file))
        this.save(seed(id, (read(printed) as Sheet).content, set));
      return this.load();
    },
  };
}
