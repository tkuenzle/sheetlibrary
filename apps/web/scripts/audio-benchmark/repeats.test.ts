import { expect, it } from "vitest";
import { seed } from "../../harness/audio-model";
import { measureRepeats, recover } from "./repeats";

function lines(...texts: string[]) {
  return texts.map((text) => ({ text, chords: [] }));
}
function reference(...texts: string[]) {
  return seed(
    "abcdefghijkl",
    {
      format: "chordsheet",
      version: 1,
      sections: [{ lines: lines(...texts) }],
    },
    "tuning",
  );
}

it("scores a partial chorus in order even with a changed word", () => {
  const chorus = ["One", "Two", "Sing with me"];
  const ref = reference(...chorus, "One", "Two", "Sing with us", "End");
  ref.omit = [3, 4, 5];
  const result = recover(
    ref,
    "missing",
    lines(...chorus, "One", "Sing with me", "End"),
    [3, 4],
  );
  expect(result.counts).toEqual({
    exact: { recovered: 1, missing: 1 },
    varied: { recovered: 1, missing: 0 },
  });
  expect([...result.recovered]).toEqual([
    [3, 3],
    [5, 4],
  ]);
});

it("charges a false repeat on complete lyrics or in the wrong gap", () => {
  const ref = reference("Start", "Again", "End");
  ref.omit = [1];
  expect(
    recover(ref, "complete", lines("Start", "Again", "Again", "End"), [2])
      .extra,
  ).toBe(1);
  const result = recover(ref, "missing", lines("Start", "End", "Again"), [2]);
  expect(result.extra).toBe(1);
  expect(result.counts.varied.missing).toBe(1);
});

it("distinguishes an identical final text from matching the reviewed gap", () => {
  const ref = reference("A", "B", "A", "B", "A", "B");
  ref.omit = [2, 3];
  const score = (added: number[]) =>
    measureRepeats(
      ref,
      "missing",
      ref.sheet,
      added,
      Array.from({ length: 6 }, () => [0]),
    );
  expect(score([4, 5])).toMatchObject({
    extra: 2,
    passages: { whole: 0, partial: 0, missed: 1 },
    text: { missing: 0, extra: 0 },
  });
  expect(score([2, 3]).passages).toEqual({ whole: 1, partial: 0, missed: 0 });
});

it("counts partial passages separately from wholly missed ones", () => {
  const ref = reference("A", "B", "C", "A", "B");
  ref.omit = [0, 1, 3, 4];
  const sheet = reference("A", "C").sheet;
  const result = measureRepeats(
    ref,
    "missing",
    sheet,
    [0],
    Array.from({ length: 5 }, () => [0]),
  );
  expect(result.passages).toEqual({ whole: 0, partial: 1, missed: 1 });
  expect(result.text).toEqual({ missing: 3, extra: 0 });
});

it("scores each pass on its own words and chords without moving the next verse", () => {
  const ref = reference("Sing now", "Sing it now", "Next");
  ref.omit = [1];
  const [first, second, last] = ref.sheet.sections[0]?.lines ?? [];
  if (!first || !second || !last) throw new Error("Missing test lines");
  first.chords.push({ root: "G", at: 5 });
  second.chords.push({ root: "D", at: 8 });
  last.chords.push({ root: "C", at: 0 });
  const sheet = structuredClone(ref.sheet);
  const section = sheet.sections[0];
  if (!section) throw new Error("Missing test section");
  section.lines[1] = {
    text: "Sing now",
    chords: [{ root: "D", at: 5 }],
  };
  const measure = () =>
    measureRepeats(ref, "missing", sheet, [1], [[0, 5], [0, 5, 8], [0]]);
  expect(measure().errors.varied).toEqual({ words: 3, errors: 1 });
  expect(measure().exact.recovered.hits).toBe(1);
  section.lines[1] = first;
  expect(measure().exact.recovered.hits).toBe(0);
  expect(measure().exact.retained.hits).toBe(2);
});
