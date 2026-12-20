import { type Line, type ChordSheet } from "chordsheet";
import { expect, it } from "vitest";
import { seed } from "../../harness/audio-model";
import { edits, match } from "./align";
import { placement, placementRates } from "./score";

function line(names: string, text = "Sing it now") {
  return {
    text,
    chords: Array.from(names, (root, i) => ({ root, at: text ? i : 0 })),
  };
}
function sheet(...lines: Line[]): ChordSheet {
  return { format: "chordsheet", version: 1, sections: [{ lines }] };
}
it.each([
  ["CGAF", "CAF", 3, 0, 0, 1],
  ["CGF", "CDFA", 2, 1, 1, 0],
  ["CC", "C", 1, 0, 0, 1],
] as const)("aligns %s with %s", (a, b, right, wrong, extra, missing) => {
  const ref = seed("abcdefghijkl", sheet(line(a)), "tuning");
  const { pairs } = match(ref, sheet(line(b)), "exact", "complete", [
    [0, 5, 8],
  ]);
  expect(edits(pairs)).toEqual({ right, wrong, extra, missing });
});
it("keeps the outro separate from the intro and skips both sides of unsure lines", () => {
  const ref = seed(
    "abcdefghijkl",
    sheet(line("CG", ""), line("A"), line("B"), line("G", "")),
    "tuning",
  );
  ref.unsure = [0, 1];
  const got = sheet(line("D", ""), line("EE"), line("B"), line("A", ""));
  const { pairs, skipped } = match(ref, got, "exact", "complete", [[0], [0]]);
  expect(skipped).toEqual({ want: 3, got: 3 });
  expect(edits(pairs)).toEqual({ right: 1, wrong: 1, missing: 0, extra: 0 });
  expect(pairs[0]?.got?.index).toBe(3);
});
it("cannot move an intro chord to the outro", () => {
  const ref = seed("abcdefghijkl", sheet(line("G", ""), line("C")), "tuning");
  expect(
    edits(
      match(ref, sheet(line("C"), line("G", "")), "exact", "complete", [[0]])
        .pairs,
    ),
  ).toEqual({ right: 1, wrong: 0, extra: 1, missing: 1 });
});
it("keeps sung matches in playing order across instrumental breaks", () => {
  const ref = seed(
    "abcdefghijkl",
    sheet(line("C"), line("G", ""), line("")),
    "tuning",
  );
  const got = sheet(line(""), line("G", ""), line("C"));
  const { pairs } = match(ref, got, "exact", "complete", [[0], [0]]);
  expect(edits(pairs)).toEqual({ right: 1, wrong: 0, missing: 1, extra: 1 });
});
it("measures exact and adjacent syllables, including an extra in F1", () => {
  const ref = seed("abcdefghijkl", sheet(line("CG", "Melody")), "tuning");
  const got = sheet({
    text: "Melody",
    chords: [
      { root: "C", at: 0 },
      { root: "G", at: 4 },
      { root: "A", at: 5 },
    ],
  });
  const { pairs } = match(ref, got, "exact", "complete", [[0, 1, 4]]);
  expect(placementRates(placement(pairs))).toEqual({
    exactPlacement: 0.5,
    withinOne: 1,
    precision: 1 / 3,
    recall: 1 / 2,
    f1: 0.4,
  });
});
it("compares the same retained lines when the second chorus is missing", () => {
  const complete = sheet(line("C"), line("G"), line("A"));
  const ref = seed("abcdefghijkl", complete, "tuning");
  ref.omit = [1];
  const shorter = sheet(line("C"), {
    text: "Sing it now",
    chords: [{ root: "A", at: 8 }],
  });
  const full = match(
    ref,
    complete,
    "simplified",
    "complete",
    Array(3).fill([0, 5, 8]) as number[][],
    true,
  );
  const short = match(
    ref,
    shorter,
    "simplified",
    "missing",
    [
      [0, 5, 8],
      [0, 5, 8],
    ],
    true,
  );
  expect(edits(full.pairs)).toEqual(edits(short.pairs));
  expect(placementRates(placement(full.pairs)).f1).toBe(1);
  expect(placementRates(placement(short.pairs))).toMatchObject({
    withinOne: 0.5,
    f1: 0.5,
  });
});
