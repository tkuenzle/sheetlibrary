import { expect, it } from "vitest";
import { readPhotoAnswer } from "chordsheet";
import { seed } from "../../harness/audio-model";
import { report } from "./report";
import { rates } from "./run";
import { budgets, highlights, score, type Prediction } from "./score";

function example() {
  const ref = seed(
    "abcdefghijkl",
    readPhotoAnswer("[G]Sing [A]it\n[G]Too").content,
    "tuning",
  );
  ref.unsure = [1];
  return score(
    ref,
    "complete",
    {
      seconds: 1,
      cues: {},
      syllables: [[0, 5], [0]],
      answer: {
        text: "[D]Sing [E]it\n[D]Too",
        key: { tonic: "C", minor: false },
        escapes: {},
        guesses: [0.4, 0.62, 0.2].map((p, i) => [
          [i === 1 ? "E" : "D", p],
          [i === 1 ? "A" : "G", 0.2],
          ["C", 0.1],
        ]),
      },
    },
    "exact",
    0.62,
  );
}
it("charges repeated highlights to effort and keeps the next change's alternatives", () => {
  const ref = seed(
    "abcdefghijkl",
    readPhotoAnswer("[D]Sing [G]it").content,
    "tuning",
  );
  const { counts, predictions } = score(
    ref,
    "complete",
    {
      seconds: 1,
      cues: {},
      syllables: [[0, 5]],
      answer: {
        text: "[D]Si[D]ng [A]it",
        key: { tonic: "D", minor: false },
        escapes: {},
        guesses: [
          [
            ["D", 0.8],
            ["C", 0.1],
            ["G", 0.05],
          ],
          [
            ["D", 0.3],
            ["A", 0.2],
            ["C", 0.1],
          ],
          [
            ["A", 0.4],
            ["G", 0.3],
            ["C", 0.1],
          ],
        ],
      },
    },
    "exact",
    0.62,
  );
  expect(counts).toMatchObject({
    wrong: 1,
    extra: 0,
    repeatedImported: 1,
    importedSung: 2,
  });
  expect(predictions.map((p) => p.error)).toEqual([false, null, true]);
  expect(highlights(predictions, counts.wrong)).toMatchObject({
    effort: 2 / 3,
    errorAmongMarked: 1,
    offered: 1,
  });
});
it("does not treat a chord that crossed a break as a mistake", () => {
  const ref = seed(
    "abcdefghijkl",
    readPhotoAnswer("[C]Sing [G]it\n[F]").content,
    "tuning",
  );
  const { counts, predictions } = score(
    ref,
    "complete",
    {
      seconds: 1,
      cues: {},
      syllables: [[0, 5]],
      answer: {
        text: "[C]Sing it\n[G][F]",
        key: { tonic: "C", minor: false },
        escapes: {},
        guesses: ["C", "G", "F"].map((name) => [
          [name, 0.4],
          ["A", 0.2],
          ["D", 0.1],
        ]),
      },
    },
    "exact",
    0.62,
  );
  expect(predictions.map((p) => p.error)).toEqual([false, false, false]);
  expect(counts).toMatchObject({
    crossed: 1,
    rightSung: 2,
    rightInstrumental: 1,
    recognized: 2,
    exact: 1,
    near: 1,
    referenceSung: 2,
    importedSung: 1,
    hits: 1,
  });
});
it("checks guesses before and after the app threshold, including equality", () => {
  const { counts, predictions } = example();
  expect(counts).toMatchObject({
    wrong: 2,
    skippedReference: 1,
    skippedImported: 1,
  });
  expect(highlights(predictions, counts.wrong)).toMatchObject({
    effort: 2 / 3,
    errorRecall: 0.5,
    errorAmongMarked: 1,
    errorAmongUnmarked: 1,
    available: 1,
    offered: 0.5,
  });
});
it("includes unsure highlights only in effort", () => {
  const predictions = Array.from({ length: 10 }, (_, i) => ({
    likelihood: 0,
    marked: i < 2,
    error: i < 2 ? null : false,
    alternative: false,
  }));
  expect(highlights(predictions, 0)).toMatchObject({
    effort: 0.2,
    errorAmongUnmarked: 0,
    errorAmongMarked: null,
    offered: null,
  });
});
it("checks the review example", () => {
  const predictions = Array.from({ length: 20 }, (_, i) => ({
    likelihood: i / 20,
    marked: i < 5,
    error: i < 3 || i === 7,
    alternative: false,
  }));
  expect(highlights(predictions, 4)).toMatchObject({
    effort: 0.25,
    errorRecall: 0.75,
    errorAmongMarked: 3 / 5,
    errorAmongUnmarked: 1 / 15,
  });
});
it("keeps ties together, never exceeding the budget", () => {
  const predictions: Prediction[] = Array.from({ length: 20 }, (_, i) => ({
    likelihood: i === 2 ? 0.05 : i / 20,
    marked: false,
    error: i < 3,
    alternative: false,
  }));
  const sweep = budgets(predictions);
  expect(sweep.map((b) => b.marked)).toEqual([1, 3, 4, 5, 6]);
  expect(sweep.map((b) => b.caught)).toEqual([1, 3, 3, 3, 3]);
  expect(budgets([])[0]?.recall).toBeNull();
});

it("scores the supplied lines and their guesses without an added repeat", () => {
  const ref = seed(
    "abcdefghijkl",
    readPhotoAnswer("[C]Sing\n\n[G]Too\n\n[D]Sing\n\n[A]End").content,
    "tuning",
  );
  ref.omit = [2];
  const guess = (name: string, p: number) =>
    [
      [name, p],
      ["E", 0.1],
      ["F", 0.05],
    ] as [[string, number], [string, number], [string, number]];
  const job = {
    seconds: 1,
    cues: {},
    added: [2],
    syllables: [[0], [0], [0]],
    answer: {
      text: "[C]Sing\n\n[G]Too\n\n[B]Sing\n\n[A]End",
      key: { tonic: "C", minor: false },
      escapes: {},
      guesses: [
        guess("C", 0.9),
        guess("G", 0.8),
        guess("B", 0.2),
        guess("A", 0.7),
      ],
    },
  };
  const { counts, predictions } = score(ref, "missing", job, "exact", 0.62);
  expect(counts).toMatchObject({ right: 3, wrong: 0, missing: 0, extra: 0 });
  expect(predictions.map((p) => p.likelihood)).toEqual([0.9, 0.8, 0.7]);
  const reading = {
    ref,
    version: "1",
    input: "",
    variant: "missing" as const,
    elapsed: 1,
    cost: 1,
    job,
  };
  const run = {
    date: "",
    revision: "",
    threshold: 0.62,
    rates,
    readings: [reading],
  };
  expect(report(run)[0]).toMatchObject({
    repeats: { overall: { restored: 1, missing: 0, extra: 0 } },
    exact: { failures: 0 },
  });
});
