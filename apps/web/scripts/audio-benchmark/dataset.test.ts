import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type ChordSheet, transposeSheet } from "chordsheet";
import { expect, it } from "vitest";
import { instrumental, lyrics } from "../../harness/audio-model";
import { song } from "./dataset";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "recording-"));
  const id = "abcdefghijkl";
  const dir = join(root, "songs", "example");
  mkdirSync(dir, { recursive: true });
  const content: ChordSheet = {
    format: "chordsheet",
    version: 1,
    key: { tonic: "C", minor: false },
    sections: Array.from({ length: 3 }, () => ({
      label: "Chorus",
      lines: [{ text: "Sing", chords: [{ at: 0, root: "C" }] }],
    })),
  };
  const printed = join(dir, "expected.json");
  writeFileSync(printed, JSON.stringify({ id, content }));
  return { root, printed, data: song(root, id) };
}

it("copies chord lines without their words, label or empty rows", () => {
  const source = {
    label: "Verse",
    lines: [
      {
        text: "Play along",
        chords: [
          { root: "C", bass: "E", at: 0 },
          { root: "G", suffix: "7", at: 5 },
        ],
      },
      { text: "A pause", chords: [] },
      { text: "Come back", chords: [{ root: "C", at: 5 }] },
    ],
  };
  const copy = instrumental(source);
  expect(copy).toEqual({
    lines: [
      {
        text: "",
        chords: [
          { root: "C", bass: "E", at: 0 },
          { root: "G", suffix: "7", at: 0 },
        ],
      },
      { text: "", chords: [{ root: "C", at: 0 }] },
    ],
  });
  expect(source.lines[0]?.chords[1]?.at).toBe(5);
  expect(
    instrumental({ lines: [{ text: "A pause", chords: [] }] }).lines,
  ).toEqual([]);
});

it("saves a transposed copy once without changing the photo reference", ({
  onTestFinished,
}) => {
  const { root, printed, data } = fixture();
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  const before = readFileSync(printed);
  const ref = data.prepare("tuning");
  ref.sheet = transposeSheet(
    ref.sheet,
    { tonic: "C", minor: false },
    { tonic: "D", minor: false },
  );
  data.save(ref);
  expect(
    data.prepare("tuning").sheet.sections[0]?.lines[0]?.chords[0]?.root,
  ).toBe("D");
  expect(readFileSync(printed)).toEqual(before);
});

it("keeps the first and third identical chorus in the same set", ({
  onTestFinished,
}) => {
  const { root, data } = fixture();
  onTestFinished(() => {
    rmSync(root, { recursive: true });
  });
  data.save({ ...data.prepare("test"), unsure: [0, 1], omit: [1] });
  const ref = data.load();
  expect(ref).toMatchObject({ set: "test", unsure: [0, 1] });
  expect(lyrics(ref, "complete").occurrences).toEqual([0, 1, 2]);
  expect(lyrics(ref, "missing")).toEqual({
    text: "[Chorus]\nSing\n\n[Chorus]\nSing",
    occurrences: [0, 2],
  });
  expect(() => {
    data.save({ ...ref, set: "tuning" });
  }).toThrow("between sets");
});
