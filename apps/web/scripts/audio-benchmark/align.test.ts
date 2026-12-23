import { readPhotoAnswer, type Line, type ChordSheet } from "chordsheet";
import { expect, it } from "vitest";
import { linesOf, seed } from "../../harness/audio-model";
import { edits, match } from "./align";
import { type Rule } from "./chords";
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
it("counts a held chord once across breaks and sections", () => {
  const ref = seed(
    "abcdefghijkl",
    sheet(line("AD", ""), line("D"), line("D"), line("D", "")),
    "tuning",
  );
  ref.sheet.sections.push({ lines: [line("DG")] });
  const got = sheet(line("AD", ""), line(""), line(""), line("DG"));
  const { pairs, repeated } = match(ref, got, "simplified", "complete", [
    [0],
    [0],
    [0],
  ]);
  expect(edits(pairs)).toEqual({ right: 3, wrong: 0, missing: 0, extra: 0 });
  expect(repeated).toEqual({ want: 4, got: 1 });
});
it("starts again after a break when only sung lines are judged", () => {
  const ref = seed(
    "abcdefghijkl",
    sheet(line("C"), line("G", ""), line("G"), line("G")),
    "tuning",
  );
  const got = sheet(line("C"), line("G"), line(""));
  const syllables = [[0], [0], [0]];
  const { pairs, repeated } = match(
    ref,
    got,
    "exact",
    "complete",
    syllables,
    true,
  );
  expect(placement(pairs)).toMatchObject({
    referenceSung: 2,
    importedSung: 2,
    hits: 2,
  });
  expect(repeated).toEqual({ want: 1, got: 0 });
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

// Read [A] as chords before letters, one line each. Every syllable starts a word.
function across(a: string, b: string, rule: Rule = "exact", unsure = [-1]) {
  const ref = seed("abcdefghijkl", readPhotoAnswer(a).content, "tuning");
  ref.unsure = unsure.filter((n) => n >= 0);
  const cuts = linesOf(ref.sheet)
    .filter((l) => l.text.trim())
    .map((l) => Array.from(l.text.matchAll(/\S+/g), (m) => m.index));
  const got = readPhotoAnswer(b).content;
  const { pairs } = match(ref, got, rule, "complete", cuts);
  const { crossed, recognized, exact, near } = placement(pairs);
  const moves = pairs.filter((p) => p.want && p.got?.sung === !p.want.sung);
  expect(moves).toHaveLength(crossed);
  return { ...edits(pairs), crossed, recognized, exact, near };
}
const clean = { wrong: 0, missing: 0, extra: 0 };
it.each(["exact", "simplified"] as const)(
  "matches changes just across a break under %s scoring",
  (rule) => {
    // The last sung change lands in the break.
    expect(
      across(
        "[C]Sing [G]it\n[Am][F]\nNow",
        "[C]Sing it\n[G][Am][F]\nNow",
        rule,
      ),
    ).toEqual({
      ...clean,
      right: 4,
      crossed: 1,
      recognized: 2,
      exact: 1,
      near: 1,
    });
    // The first sung change lands in the break.
    expect(
      across("Sing\n[Am][F]\n[C]Now", "Sing\n[Am][F][C]\nNow", rule),
    ).toMatchObject({ ...clean, right: 3, crossed: 1, exact: 0 });
    // Intro chords land on the first word.
    expect(
      across("[A][D]\n[D]Sing [Em]it", "[A]Si[D]ng [Em]it", rule),
    ).toMatchObject({ ...clean, right: 3, crossed: 2, recognized: 1 });
    // Other chords in the break are missing.
    expect(
      across(
        "[C]Sing [G]it\n[Am][F][D]\nNow",
        "[C]Sing it\n[G][Am]\nNow",
        rule,
      ),
    ).toMatchObject({ ...clean, right: 3, missing: 2, crossed: 1 });
  },
);
it("compares changes across a break under each chord rule", () => {
  const [a, b] = ["[C]Sing [G7]it\n[F]", "[C]Sing it\n[G][F]"] as const;
  expect(across(a, b, "simplified")).toMatchObject({ ...clean, crossed: 1 });
  expect(across(a, b, "exact")).toMatchObject({ crossed: 0, missing: 1 });
});
it("ignores a held chord written again beside a crossing", () => {
  expect(
    across("[Bb]Sing [Eb]it\n[Eb][Bb][Db]", "[Bb]Sing it\n[Bb][Eb][Bb][Db]"),
  ).toMatchObject({ ...clean, right: 4, crossed: 1 });
});
it("does not let a held chord hide a missing change", () => {
  expect(
    across("[F]Sing [G]it [C]now\n[C][Am]", "[F]Sing it now\n[F][Am]"),
  ).toMatchObject({ right: 2, missing: 2, extra: 0, crossed: 0 });
});
it("moves a missing change into the break on a tie", () => {
  const result = across("[F]Sing [C]it\n[G][C][D]", "[F]Sing it\n[C][D]");
  expect(result).toMatchObject({ right: 3, missing: 2, crossed: 1 });
});
it("keeps a right match on its own sung line on a tie", () => {
  expect(across("[G]Si[A]ng [D]it\n[A][D]", "[G]Si[A]ng it")).toMatchObject({
    right: 2,
    missing: 3,
    crossed: 0,
    recognized: 2,
  });
});
it("leaves a change that already matches where it is", () => {
  expect(across("Sing [A]it", "Sing [A]i[D]t\n[A]")).toMatchObject({
    right: 1,
    extra: 2,
    crossed: 0,
    exact: 1,
  });
});
it("does not cross beside an unsure line or break", () => {
  const a = "[C]Sing [G]it\n[Am][F]\nNow";
  const b = "[C]Sing it\n[G][Am][F]\nNow";
  expect(across(a, b, "exact", [1])).toMatchObject({ crossed: 0, missing: 1 });
  expect(across(a, b, "exact", [0])).toMatchObject({ crossed: 0, extra: 1 });
});
it("keeps playing order around a break only the import has", () => {
  // Without a split, the D after the break could match the one before it.
  expect(
    across("[C]Sing [G]it\n[D]Now [A]then", "[C]Sing [D]it\n[G]\nNow [A]then"),
  ).toMatchObject({ right: 3, missing: 1, extra: 1, crossed: 1 });
});
