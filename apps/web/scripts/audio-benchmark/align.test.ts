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
  ["CC", "C", 1, 0, 0, 0],
  ["CAC", "CA", 2, 0, 0, 1],
] as const)("aligns %s with %s", (a, b, right, wrong, extra, missing) => {
  const ref = seed("abcdefghijkl", sheet(line(a)), "tuning");
  const { pairs } = match(ref, sheet(line(b)), "exact", "complete", [
    [0, 5, 8],
  ]);
  expect(edits(pairs)).toEqual({ right, wrong, extra, missing });
});
it("counts the first chord in a run and keeps its placement and guess index", () => {
  const ref = seed("abcdefghijkl", sheet(line("D"), line("DA")), "tuning");
  const got = sheet(line("DD"), line("DAA"));
  const { pairs, repeated } = match(ref, got, "exact", "complete", [[0], [0]]);
  expect(repeated).toEqual({ want: 1, got: 3 });
  expect(pairs.map((p) => p.got?.index)).toEqual([0, 3]);
  expect(placement(pairs)).toMatchObject({
    referenceSung: 2,
    importedSung: 2,
    hits: 2,
  });
  const early = match(
    seed(
      "abcdefghijkl",
      sheet({ text: "Sing it now", chords: [{ root: "D", at: 1 }] }),
      "tuning",
    ),
    sheet(line("DD")),
    "exact",
    "complete",
    [[0]],
  );
  expect(placement(early.pairs).hits).toBe(0);
});
it("keeps section openings and switches between singing and playing", () => {
  const ref = seed(
    "abcdefghijkl",
    sheet(line("DD", ""), line("A", ""), line("A")),
    "tuning",
  );
  ref.sheet.sections.push({ lines: [line("A")] });
  const got = sheet(line("DAA", ""), line("A"), line("A"));
  const result = match(ref, got, "simplified", "complete", [[0], [0]]);
  expect(edits(result.pairs)).toEqual({
    right: 4,
    wrong: 0,
    missing: 0,
    extra: 0,
  });
  expect(result.repeated).toEqual({ want: 1, got: 1 });
  const missing = match(
    ref,
    sheet(line("DA", ""), line(""), line("A")),
    "exact",
    "complete",
    [[0], [0]],
  );
  expect(edits(missing.pairs).missing).toBe(1);
});
it("applies the chord rule before checking for repeats", () => {
  const ref = seed("abcdefghijkl", sheet(line("D")), "tuning");
  const got = sheet({
    text: "Sing it now",
    chords: [
      { root: "D", at: 0 },
      { root: "D", suffix: "7", at: 1 },
      { root: "D", bass: "A", at: 2 },
      { root: "D", suffix: "sus4", at: 3 },
    ],
  });
  expect(edits(match(ref, got, "exact", "complete", [[0]]).pairs).extra).toBe(
    3,
  );
  expect(
    edits(match(ref, got, "simplified", "complete", [[0]]).pairs).extra,
  ).toBe(1);
});
it("restarts after skipped or omitted lines without counting skipped repeats twice", () => {
  const full = sheet(line("A"), line("AA"), line("A"));
  const ref = seed("abcdefghijkl", full, "tuning");
  ref.unsure = [1];
  const result = match(ref, full, "exact", "complete", [[0], [0], [0]]);
  expect(result.skipped).toEqual({ want: 2, got: 2 });
  expect(result.repeated).toEqual({ want: 0, got: 0 });
  expect(placement(result.pairs).hits).toBe(2);
  ref.unsure = [];
  ref.omit = [1];
  for (const variant of ["complete", "missing"] as const) {
    const shorter = variant === "missing";
    const retained = match(
      ref,
      shorter ? sheet(line("A"), line("A")) : full,
      "exact",
      variant,
      shorter ? [[0], [0]] : [[0], [0], [0]],
      true,
    );
    expect(placement(retained.pairs).hits).toBe(2);
  }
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
