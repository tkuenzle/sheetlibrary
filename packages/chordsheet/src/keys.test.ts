import { describe, expect, it } from "vitest";

import { writeMarkedChord } from "./chord-mark";
import {
  chordsOfKey,
  guessKey,
  type Key,
  keyAbove,
  keysToMoveTo,
  readCapo,
  readKey,
  semitonesBetween,
  shapesKey,
  sheetChords,
  songKey,
  stepKey,
  transposeChord,
  transposeSheet,
  versionKey,
  writeKey,
} from "./keys";
import { guessed, line, read, section, sheet } from "./test-helpers";

const major = (tonic: string): Key => ({ tonic, minor: false });
const minor = (tonic: string): Key => ({ tonic, minor: true });

// Chords given as text, in order.
function chords(...texts: string[]) {
  return texts.map(read);
}

// Moves chords given as text, and writes them back.
function moved(from: Key, to: Key, ...texts: string[]): string[] {
  return chords(...texts).map((chord) =>
    writeMarkedChord(transposeChord(chord, from, to)),
  );
}

// "Amazing Grace" (public domain), the chords of its first verse.
const amazingGrace = [
  "G",
  "G7",
  "C",
  "G",
  "D",
  "G",
  "G7",
  "C",
  "G",
  "Em",
  "D",
  "G",
];
// "Greensleeves" (traditional), the chords of its first verse.
const greensleeves = [
  "Em",
  "G",
  "D",
  "Bm",
  "Em",
  "C",
  "B7",
  "Em",
  "G",
  "D",
  "Bm",
  "Em",
  "B7",
  "Em",
];

describe("Keys to move to", () => {
  it("lists major keys with the fewer accidentals, and both at the tie", () => {
    expect(keysToMoveTo(false).map((cell) => cell.map((k) => k.tonic))).toEqual(
      [
        ["C"],
        ["Db"],
        ["D"],
        ["Eb"],
        ["E"],
        ["F"],
        ["F#", "Gb"],
        ["G"],
        ["Ab"],
        ["A"],
        ["Bb"],
        ["B"],
      ],
    );
  });

  it("lists minor keys with their own spellings", () => {
    const cells = keysToMoveTo(true);
    expect(cells.map((cell) => cell.map((k) => k.tonic))).toEqual([
      ["C"],
      ["C#"],
      ["D"],
      ["D#", "Eb"],
      ["E"],
      ["F"],
      ["F#"],
      ["G"],
      ["G#"],
      ["A"],
      ["Bb"],
      ["B"],
    ]);
    expect(cells.flat().every((k) => k.minor)).toBe(true);
  });
});

describe("Moving chords to a key", () => {
  it("spells chords in a flat key with flats", () => {
    expect(moved(major("G"), major("Bb"), "G", "Cmaj7", "D", "Em")).toEqual([
      "Bb",
      "Ebmaj7",
      "F",
      "Gm",
    ]);
  });

  it("moves the bass too", () => {
    expect(moved(major("G"), major("A"), "G/B")).toEqual(["A/C#"]);
  });

  it("keeps a chord outside the key in its place in the key", () => {
    // F is the flat seventh in G, and G in A.
    expect(moved(major("G"), major("A"), "F")).toEqual(["G"]);
  });

  it("keeps the mark", () => {
    expect(moved(major("G"), major("A"), "(C)", "[D7]")).toEqual([
      "(D)",
      "[E7]",
    ]);
  });

  it("spells sharp keys with sharps", () => {
    expect(moved(major("C"), major("F#"), "C", "F", "G", "Am", "Bdim")).toEqual(
      ["F#", "B", "C#", "D#m", "E#dim"],
    );
  });

  // Scenario "Alternatives move too".
  it("moves the alternatives and keeps the likelihoods", () => {
    expect(
      transposeChord(
        guessed("G", 0.52, ["C", 0.31], ["Em", 0.12]),
        major("C"),
        major("D"),
      ),
    ).toEqual(guessed("A", 0.52, ["D", 0.31], ["F#m", 0.12]));
  });
});

describe("Moving a sheet to a key", () => {
  it("moves every chord, the bass too", () => {
    const amazing = sheet(
      section(line("Amazing grace", [0, "G"], [8, "G/B"])),
      section(line("How sweet", [0, "C"], [4, "D7"])),
    );
    expect(transposeSheet(amazing, major("G"), major("A"))).toEqual(
      sheet(
        section(line("Amazing grace", [0, "A"], [8, "A/C#"])),
        section(line("How sweet", [0, "D"], [4, "E7"])),
      ),
    );
  });

  it("respells a sheet in the same key spelled another way", () => {
    expect(
      transposeSheet(
        sheet(section(line("Hello", [0, "G#"], [3, "C#"]))),
        major("G#"),
        major("Ab"),
      ),
    ).toEqual(sheet(section(line("Hello", [0, "Ab"], [3, "Db"]))));
  });

  it("moves a set key with the chords, and sets none without one", () => {
    const set = { ...sheet(section(line("Hi", [0, "G"]))), key: major("G") };
    expect(transposeSheet(set, major("G"), major("A")).key).toEqual(major("A"));
    const unset = sheet(section(line("Hi", [0, "G"])));
    expect(transposeSheet(unset, major("G"), major("A"))).not.toHaveProperty(
      "key",
    );
  });
});

describe("Stepping by a semitone", () => {
  it("lands on the listed key", () => {
    expect(stepKey(major("G"), 1)).toEqual(major("Ab"));
    expect(stepKey(major("C"), 1)).toEqual(major("Db"));
    expect(stepKey(minor("Bb"), -1)).toEqual(minor("A"));
  });

  it("lands on F# and Ebm at the tie", () => {
    expect(stepKey(major("G"), -1)).toEqual(major("F#"));
    expect(stepKey(major("F"), 1)).toEqual(major("F#"));
    expect(stepKey(minor("E"), -1)).toEqual(minor("Eb"));
    expect(stepKey(minor("D"), 1)).toEqual(minor("Eb"));
  });
});

describe("Keys at a distance", () => {
  it("lands on the listed key", () => {
    expect(keyAbove(major("G"), 2)).toEqual(major("A"));
    expect(keyAbove(minor("E"), 2)).toEqual(minor("F#"));
    expect(keyAbove(major("A"), -3)).toEqual(major("F#"));
  });

  it("counts semitones up", () => {
    expect(semitonesBetween(major("G"), major("A"))).toBe(2);
    expect(semitonesBetween(major("A"), major("G"))).toBe(10);
    expect(semitonesBetween(major("G#"), major("Ab"))).toBe(0);
  });
});

// Scenario "Song key set to minor" (sheet-versions).
describe("The key of a version", () => {
  it("keeps its own key in the same mode", () => {
    expect(versionKey(major("A"), major("G"))).toEqual(major("A"));
    expect(versionKey(major("Gb"), major("G"))).toEqual(major("Gb"));
  });

  it("takes the relative key in the other mode", () => {
    expect(versionKey(major("A"), minor("E"))).toEqual(minor("F#"));
    expect(versionKey(minor("F#"), major("G"))).toEqual(major("A"));
    expect(versionKey(major("Bb"), minor("E"))).toEqual(minor("G"));
  });

  it("keeps the sharp or flat on the tie", () => {
    expect(versionKey(major("Gb"), minor("E"))).toEqual(minor("Eb"));
    expect(versionKey(major("F#"), minor("E"))).toEqual(minor("D#"));
    expect(versionKey(minor("Eb"), major("G"))).toEqual(major("Gb"));
    expect(versionKey(minor("D#"), major("G"))).toEqual(major("F#"));
  });
});

describe("Reading a key", () => {
  it("reads a key to move to", () => {
    expect(readKey("A", false)).toEqual(major("A"));
    expect(readKey("F#m", true)).toEqual(minor("F#"));
    expect(readKey("Gb", false)).toEqual(major("Gb"));
  });

  it("reads nothing in the other mode", () => {
    expect(readKey("Am", false)).toBeNull();
    expect(readKey("A", true)).toBeNull();
  });

  it("reads nothing that isn't listed", () => {
    expect(readKey("G#", false)).toBeNull();
    expect(readKey("H", false)).toBeNull();
    expect(readKey("", false)).toBeNull();
  });
});

describe("Reading a capo", () => {
  it("reads a fret from 1 to 9", () => {
    expect(readCapo("3")).toBe(3);
    expect(readCapo("9")).toBe(9);
  });

  it("reads nothing else", () => {
    expect(readCapo("0")).toBeNull();
    expect(readCapo("10")).toBeNull();
    expect(readCapo("12")).toBeNull();
    expect(readCapo("x")).toBeNull();
    expect(readCapo("03")).toBeNull();
    expect(readCapo("")).toBeNull();
  });
});

describe("Shapes for a capo", () => {
  it("moves down by the frets", () => {
    expect(shapesKey(major("Bb"), 3)).toEqual(major("G"));
    expect(
      moved(major("Bb"), shapesKey(major("Bb"), 3), "Bb", "Eb", "F"),
    ).toEqual(["G", "C", "D"]);
  });

  it("lands on the tie as a step does", () => {
    expect(shapesKey(major("Bb"), 4)).toEqual(major("F#"));
    expect(shapesKey(minor("F"), 2)).toEqual(minor("Eb"));
  });
});

describe("Respelling", () => {
  it("respells G# as Ab without moving it", () => {
    expect(moved(major("G#"), major("Ab"), "G#", "C#", "D#", "Fm")).toEqual([
      "Ab",
      "Db",
      "Eb",
      "Fm",
    ]);
  });
});

describe("Guessing the key", () => {
  it("guesses a major sheet", () => {
    expect(guessKey(chords(...amazingGrace))).toEqual(major("G"));
  });

  it("keeps the sheet's spelling", () => {
    const inGSharp = moved(major("G"), major("G#"), ...amazingGrace);
    expect(inGSharp).toContain("C#");
    expect(guessKey(chords(...inGSharp))).toEqual(major("G#"));
  });

  it("guesses a minor sheet", () => {
    expect(guessKey(chords(...greensleeves))).toEqual(minor("E"));
  });

  it("guesses G for G, C and D", () => {
    expect(guessKey(chords("G", "C", "D", "G"))).toEqual(major("G"));
    expect(guessKey(chords("C", "G", "D"))).toEqual(major("G"));
  });

  it("moves the guess with the sheet", () => {
    for (const to of keysToMoveTo(false).flat()) {
      const sheet = moved(major("G"), to, ...amazingGrace);
      expect(guessKey(chords(...sheet))).toEqual(to);
    }
    for (const to of keysToMoveTo(true).flat()) {
      const sheet = moved(minor("E"), to, ...greensleeves);
      expect(guessKey(chords(...sheet))).toEqual(to);
    }
  });

  it("counts held and optional chords", () => {
    expect(guessKey(chords("(G)", "[C]", "(D)"))).toEqual(major("G"));
  });

  it("has no key without chords", () => {
    expect(guessKey([])).toBeNull();
  });
});

describe("A sheet's key", () => {
  // A sheet with one line, and a chord on each letter.
  const withChords = (...texts: string[]) =>
    sheet(
      section(
        line(
          "x".repeat(texts.length),
          ...texts.map((text, i): [number, string] => [i, text]),
        ),
      ),
    );

  it("is the key set in it", () => {
    expect(songKey({ ...withChords("G", "C", "D"), key: minor("E") })).toEqual(
      minor("E"),
    );
  });

  it("is guessed from the chords without a set key", () => {
    expect(songKey(withChords("G", "C", "D", "G"))).toEqual(major("G"));
  });

  it("is minor when the chords are", () => {
    expect(songKey(withChords(...greensleeves))).toEqual(minor("E"));
  });

  it("is guessed without the alternatives", () => {
    const withGuesses = sheet(
      section({
        text: "xxxx",
        chords: [
          { at: 0, ...guessed("G", 0.5, ["Ebm", 0.3], ["Bbm", 0.2]) },
          { at: 1, ...guessed("C", 0.5, ["Abm", 0.3]) },
          { at: 2, ...read("D") },
          { at: 3, ...read("G") },
        ],
      }),
    );
    expect(sheetChords(withGuesses).map((c) => c.root)).toEqual([
      "G",
      "C",
      "D",
      "G",
    ]);
    expect(songKey(withGuesses)).toEqual(major("G"));
  });

  it("is null without chords", () => {
    expect(songKey(sheet(section(line("Amazing grace"))))).toBeNull();
  });

  it("is written as a chord is", () => {
    expect(writeKey(major("G"))).toBe("G");
    expect(writeKey(minor("F#"))).toBe("F#m");
    expect(writeKey(minor("Bb"))).toBe("Bbm");
  });
});

describe("The chords of a key", () => {
  const written = (key: Key) => chordsOfKey(key).map(writeMarkedChord);

  it("spells a sharp key with sharps", () => {
    expect(written(major("G"))).toEqual([
      "G",
      "Am",
      "Bm",
      "C",
      "D",
      "Em",
      "F#dim",
    ]);
  });

  it("spells a flat key with flats", () => {
    expect(written(major("F"))).toEqual([
      "F",
      "Gm",
      "Am",
      "Bb",
      "C",
      "Dm",
      "Edim",
    ]);
  });

  it("lists both fifths of a minor key", () => {
    expect(written(minor("A"))).toEqual([
      "Am",
      "Bdim",
      "C",
      "Dm",
      "Em",
      "E",
      "F",
      "G",
    ]);
  });
});
