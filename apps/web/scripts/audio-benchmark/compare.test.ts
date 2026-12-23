import { readPhotoAnswer } from "chordsheet";
import { expect, it } from "vitest";
import {
  addBreak,
  linesOf,
  passageRows,
  sameWords,
  seed,
} from "../../harness/audio-model";
import { compare } from "./compare";

const sheet = (text: string) => readPhotoAnswer(text).content;

it("finds a moved chord on a repeated line and separates chord details", () => {
  const result = compare(
    sheet("[F#]Sing\n[C]Sing\n[Dm7]Now"),
    sheet("[Gb]Sing\nS[C]ing\n[Dm]Now"),
    { 0: [1, 3], 1: [5, 7], 2: [8, 10] },
  );
  expect(result.passages).toMatchObject([
    { sung: true, index: 1, cue: [5, 7], detailOnly: false },
    { sung: true, index: 2, cue: [8, 10], detailOnly: true },
  ]);
});
it("skips repeated symbols on sung lines and across instrumental rows", () => {
  const a = sheet("[D][D]\n[A]\n[A]Sing\n[A]Again");
  const b = sheet("[D][A][A]\n[A]Sing\nAgain");
  expect(compare(a, b, {}).passages).toEqual([]);
  // Only one sheet writes the held chord again when the singing starts.
  const c = sheet("[D][A]\nSing\n[A]Again");
  expect(compare(a, c, {}).passages).toEqual([]);
  const late = sheet("[D]\n[A]Sing\nAgain");
  expect(compare(a, late, {}).passages.map((p) => [p.sung, p.index])).toEqual([
    [false, 0],
    [true, 0],
  ]);
});
it("compares changes under each rule and displays the original notation", () => {
  const { passages } = compare(
    sheet("[D]Sing [D7]it"),
    sheet("[D]Si[D]ng it"),
    {},
  );
  expect(passages).toHaveLength(1);
  expect(passages[0]?.detailOnly).toBe(true);
  expect(passages[0]?.imported.chords).toHaveLength(2);
});

it("finds instrumental gaps in order and follows rows after insertions", () => {
  const ref = seed("abcdefghijkl", sheet("[C]Sing\n[G]Sing"), "tuning");
  ref.omit = [1];
  ref.unsure = [0];
  const result = compare(
    ref.sheet,
    sheet("[F]\n[C]Sing\n[D]\n[A]\n[G]Sing\n[C]"),
    {
      0: [6, 10],
      1: [20, 25],
    },
  );
  expect(result.passages.map((p) => p.cue)).toEqual([
    [0, 6],
    [10, 20],
    [25, null],
  ]);
  for (const passage of result.passages) addBreak(ref, passage, "F");
  expect(ref.omit).toEqual([3]);
  expect(ref.unsure).toEqual([1]);
  expect(result.passages.map((p) => passageRows(ref, p))).toEqual([
    { start: 0, end: 1 },
    { start: 2, end: 3 },
    { start: 4, end: 5 },
  ]);
  expect(sameWords(ref, result)).toBe(true);
  const first = linesOf(ref.sheet)[1];
  if (!first) throw new Error();
  first.text = "New lyric";
  expect(sameWords(ref, result)).toBe(false);
});

it("ignores instrumental wrapping and strips confidence from the reading", () => {
  const imported = sheet("[F][G]\n[D]Go");
  const last = linesOf(imported)[1]?.chords[0];
  if (!last) throw new Error();
  last.likelihood = 0.2;
  last.alternatives = [{ root: "E", likelihood: 0.1 }];
  const result = compare(sheet("[F]\n[G]\n[C]Go"), imported, {});
  expect(result.passages).toHaveLength(1);
  expect(result.passages[0]?.cue).toBeUndefined();
  expect(result.passages[0]?.imported.chords).toEqual([{ root: "D", at: 0 }]);
});

it("includes the previous line when its cue stretches across the break", () => {
  const result = compare(sheet("[A]Go\n[G]\n[D]Now"), sheet("[A]Go\n[D]Now"), {
    0: [5, 26],
    1: [26, 30],
  });
  expect(result.passages[0]?.cue).toEqual([5, 26]);
});
