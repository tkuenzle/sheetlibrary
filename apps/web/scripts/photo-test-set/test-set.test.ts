import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Sheet } from "chordsheet";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  addSong,
  findSong,
  hiddenCharacters,
  isSheetId,
  photoNames,
  readBatch,
  sheetFromOutput,
  sheetQuery,
  slugOf,
} from "./test-set";

// A made-up sheet: the test set's songs are under copyright and stay out of
// this repo.
function sheet(fields: Record<string, unknown> = {}) {
  return {
    id: "k3X9vQ2mLp7a",
    revision: 3,
    title: "Morning Song",
    content: {
      format: "chordsheet",
      version: 1,
      sections: [{ lines: [{ text: "Here comes the morning", chords: [] }] }],
    },
    ...fields,
  };
}

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "photo-test-set-"));
  dirs.push(dir);
  return dir;
}

// A test set like the private repo: a git repo with LFS rules for photos.
function testSet({ lfs = true } = {}): string {
  const dir = tempDir();
  execFileSync("git", ["init", "-q", dir]);
  writeFileSync(
    join(dir, ".gitattributes"),
    "*.heic filter=lfs diff=lfs merge=lfs -text\n*.jpg filter=lfs diff=lfs merge=lfs -text\n",
  );
  if (lfs) {
    execFileSync("git", [
      "-C",
      dir,
      "config",
      "filter.lfs.process",
      "git-lfs filter-process",
    ]);
  }
  return dir;
}

function photos(...names: string[]): string[] {
  const dir = tempDir();
  return names.map((name, i) => {
    const file = join(dir, name);
    writeFileSync(file, `photo ${String(i + 1)}`);
    return file;
  });
}

function song(set: string, folder: string) {
  const dir = join(set, "songs", folder);
  return {
    expected: JSON.parse(
      readFileSync(join(dir, "expected.json"), "utf8"),
    ) as unknown,
    photos: readdirSync(join(dir, "photos")),
  };
}

// Only the settings each test makes, not the machine's: whether Git LFS is
// set up must not depend on who runs the tests.
let config: string;
beforeAll(() => {
  config = mkdtempSync(join(tmpdir(), "photo-test-set-config-"));
  writeFileSync(join(config, "gitconfig"), "");
  process.env.GIT_CONFIG_GLOBAL = join(config, "gitconfig");
  process.env.GIT_CONFIG_NOSYSTEM = "1";
});

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});

afterAll(() => {
  rmSync(config, { recursive: true });
});

describe("Reading production", () => {
  it("queries a sheet by its id", () => {
    expect(sheetQuery("k3X9vQ2mLp7a")).toBe(
      `SELECT "id", "revision", "title", "artist", "content" FROM "sheet" WHERE "id" = 'k3X9vQ2mLp7a'`,
    );
  });

  it("refuses an id that isn't a sheet id", () => {
    expect(isSheetId("abc'; drop12")).toBe(false);
    expect(() => sheetQuery("abc'; drop")).toThrow("Not a sheet id");
  });

  it("reads wrangler's output into a sheet", () => {
    const row = {
      ...sheet(),
      artist: null,
      content: JSON.stringify(sheet().content),
    };
    expect(sheetFromOutput(JSON.stringify([{ results: [row] }]))).toEqual(
      sheet(),
    );
  });

  it("reads no sheet when none has the id", () => {
    expect(sheetFromOutput(JSON.stringify([{ results: [] }]))).toBeNull();
  });
});

describe("Folders and photos", () => {
  it("names a folder after the title", () => {
    expect(slugOf("Drüü Könige")).toBe("druu-konige");
    expect(slugOf("I Just Can't Wait to Be King")).toBe(
      "i-just-can-t-wait-to-be-king",
    );
    expect(slugOf("¿?")).toBe("song");
  });

  it("numbers photos in page order, with the extension in lowercase", () => {
    expect(photoNames(["/a/IMG_7.HEIC", "/b/scan.jpg"])).toEqual([
      "01.heic",
      "02.jpg",
    ]);
  });
});

describe("Adding a song", () => {
  it("writes the expected sheet and the photos as given", () => {
    const set = testSet();
    const files = photos("IMG_1.HEIC", "IMG_2.HEIC", "IMG_3.HEIC");
    const added = addSong(set, sheet(), files);
    expect(added).toMatchObject({ folder: "morning-song", replaced: false });
    const { expected, photos: names } = song(set, "morning-song");
    expect(expected).toEqual(sheet());
    expect(names).toEqual(["01.heic", "02.heic", "03.heic"]);
    expect(
      readFileSync(join(set, "songs/morning-song/photos/02.heic"), "utf8"),
    ).toBe("photo 2");
  });

  it("refuses a sheet that isn't valid, and writes nothing", () => {
    const set = testSet();
    expect(() =>
      addSong(set, sheet({ title: undefined }), photos("1.heic")),
    ).toThrow("title: Sheet has no title");
    expect(existsSync(join(set, "songs"))).toBe(false);
  });

  it("refuses a song without photos", () => {
    expect(() => addSong(testSet(), sheet(), [])).toThrow("photos");
  });

  it("refuses a photo without an LFS rule, and leaves the song as it was", () => {
    const set = testSet();
    addSong(set, sheet(), photos("1.heic"));
    expect(() =>
      addSong(set, sheet({ revision: 4 }), photos("1.heic", "2.png")),
    ).toThrow("songs/morning-song/photos/02.png");
    expect(song(set, "morning-song")).toEqual({
      expected: sheet(),
      photos: ["01.heic"],
    });
  });

  it("refuses photos when Git LFS isn't set up", () => {
    expect(() =>
      addSong(testSet({ lfs: false }), sheet(), photos("1.heic")),
    ).toThrow("git lfs install");
  });

  it("gives a new song another folder when its slug is taken", () => {
    const set = testSet();
    addSong(set, sheet(), photos("1.heic"));
    const other = sheet({ id: "Zq81mmNb0x_c" });
    expect(addSong(set, other, photos("1.heic")).folder).toBe(
      "morning-song-Zq81",
    );
  });
});

describe("Adding a song again", () => {
  it("replaces the expected sheet and photos in the same folder, after a title change", () => {
    const set = testSet();
    addSong(set, sheet(), photos("1.heic", "2.heic"));
    const renamed = sheet({ revision: 5, title: "Evening Song" });
    const added = addSong(set, renamed, photos("1.jpg"));
    expect(added).toMatchObject({ folder: "morning-song", replaced: true });
    expect(findSong(set, "k3X9vQ2mLp7a")).toBe("morning-song");
    expect(song(set, "morning-song")).toEqual({
      expected: renamed,
      photos: ["01.jpg"],
    });
    expect(readdirSync(join(set, "songs"))).toEqual(["morning-song"]);
  });

  it("keeps the song's other folders, such as prepared photos", () => {
    const set = testSet();
    addSong(set, sheet(), photos("1.heic"));
    mkdirSync(join(set, "songs/morning-song/prep-opencv"));
    writeFileSync(join(set, "songs/morning-song/prep-opencv/01.jpg"), "prep");
    addSong(set, sheet({ revision: 4 }), photos("1.heic"));
    expect(
      readFileSync(join(set, "songs/morning-song/prep-opencv/01.jpg"), "utf8"),
    ).toBe("prep");
  });
});

describe("Many songs at once", () => {
  // A batch folder with the given files, such as "k3X9vQ2mLp7a/page1.jpg".
  function batch(...files: string[]): string {
    const dir = tempDir();
    for (const file of files) {
      mkdirSync(join(dir, file, ".."), { recursive: true });
      writeFileSync(join(dir, file), file);
    }
    return dir;
  }

  it("reads a song per folder, with its photos in page order", () => {
    const dir = batch(
      "k3X9vQ2mLp7a/page10.jpg",
      "k3X9vQ2mLp7a/page2.jpg",
      "k3X9vQ2mLp7a/page1.jpg",
      "Zq81mmNb0x_c/page1.jpg",
    );
    expect(readBatch(dir)).toEqual([
      {
        name: "k3X9vQ2mLp7a",
        id: "k3X9vQ2mLp7a",
        photos: ["page1.jpg", "page2.jpg", "page10.jpg"].map((photo) =>
          join(dir, "k3X9vQ2mLp7a", photo),
        ),
      },
      {
        name: "Zq81mmNb0x_c",
        id: "Zq81mmNb0x_c",
        photos: [join(dir, "Zq81mmNb0x_c", "page1.jpg")],
      },
    ]);
  });

  it("skips hidden files", () => {
    const dir = batch(
      ".DS_Store",
      "k3X9vQ2mLp7a/.DS_Store",
      "k3X9vQ2mLp7a/1.jpg",
    );
    expect(readBatch(dir)).toEqual([
      {
        name: "k3X9vQ2mLp7a",
        id: "k3X9vQ2mLp7a",
        photos: [join(dir, "k3X9vQ2mLp7a", "1.jpg")],
      },
    ]);
  });

  it("reports what it can't add, next to the songs it can", () => {
    const dir = batch("drafts/1.jpg", "loose.jpg", "k3X9vQ2mLp7a/1.jpg");
    mkdirSync(join(dir, "Zq81mmNb0x_c"));
    expect(readBatch(dir)).toEqual([
      { name: "drafts", error: "Not a sheet id" },
      {
        name: "k3X9vQ2mLp7a",
        id: "k3X9vQ2mLp7a",
        photos: [join(dir, "k3X9vQ2mLp7a", "1.jpg")],
      },
      { name: "loose.jpg", error: "Not a folder" },
      { name: "Zq81mmNb0x_c", error: "No photos" },
    ]);
  });
});

describe("Hidden characters", () => {
  it("leaves them out of the folder name", () => {
    expect(slugOf("S gr\u00f6\u00f6sch\u00adte")).toBe("s-grooschte");
  });

  it("finds them in the title and the lyrics, and shows where they are", () => {
    const hidden = sheet({
      title: "Morning\u00adSong",
      content: {
        format: "chordsheet",
        version: 1,
        sections: [
          { label: "Verse", lines: [{ text: "Here comes", chords: [] }] },
          { lines: [{ text: "the\u200bmorning", chords: [] }] },
        ],
      },
    });
    expect(hiddenCharacters(hidden as Sheet)).toEqual([
      { where: "title", shown: "Morning{soft hyphen, U+00AD}Song" },
      {
        where: "section 2, line 1",
        shown: "the{zero-width space, U+200B}morning",
      },
    ]);
  });

  it("finds a letter from another script inside a word in Latin letters", () => {
    const line = "W\u00e4\u00e4r\u0435d Si so nett";
    const lookAlike = sheet({
      content: {
        format: "chordsheet",
        version: 1,
        sections: [{ lines: [{ text: line, chords: [] }] }],
      },
    });
    expect(hiddenCharacters(lookAlike as Sheet)).toEqual([
      {
        where: "section 1, line 1",
        shown: "W\u00e4\u00e4r{Cyrillic \u0435, U+0435}d Si so nett",
      },
    ]);
  });

  it("leaves a line fully in another script alone", () => {
    const cyrillic = "\u041f\u0440\u0438\u0432\u0435\u0442";
    const other = sheet({
      content: {
        format: "chordsheet",
        version: 1,
        sections: [{ lines: [{ text: cyrillic, chords: [] }] }],
      },
    });
    expect(hiddenCharacters(other as Sheet)).toEqual([]);
  });

  it("finds none in a sheet without them", () => {
    expect(hiddenCharacters(sheet() as Sheet)).toEqual([]);
  });

  it("still adds the song as it is stored", () => {
    const set = testSet();
    const hidden = sheet({ title: "Morning\u00adSong" });
    expect(addSong(set, hidden, photos("1.heic")).folder).toBe("morningsong");
    expect(song(set, "morningsong").expected).toEqual(hidden);
  });
});
