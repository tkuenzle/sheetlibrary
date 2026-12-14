import { describe, expect, it } from "vitest";

import {
  byLikelihood,
  hasAlternatives,
  keepChord,
  pickAlternative,
} from "./alternatives";
import { guessed, read } from "./test-helpers";

describe("pickAlternative", () => {
  it("puts the alternative in the chord's place and the chord in the list", () => {
    const g = guessed("G", 0.52, ["C", 0.31], ["Em", 0.12]);
    expect(pickAlternative(g, 0)).toEqual(
      guessed("C", 0.31, ["G", 0.52], ["Em", 0.12]),
    );
  });

  it("gives the first chord back when picked again", () => {
    const g = guessed("G", 0.52, ["C", 0.31], ["Em", 0.12]);
    expect(pickAlternative(pickAlternative(g, 0), 0)).toEqual(g);
  });

  it("keeps the mark on the spot", () => {
    const held = guessed("(G)", 0.52, ["C", 0.31]);
    expect(pickAlternative(held, 0)).toEqual(guessed("(C)", 0.31, ["G", 0.52]));
  });

  it("drops a suffix and a bass the alternative doesn't have", () => {
    const chord = guessed("Am7/G", 0.4, ["C", 0.3]);
    expect(pickAlternative(chord, 0)).toEqual(
      guessed("C", 0.3, ["Am7/G", 0.4]),
    );
  });

  it("keeps other fields, such as the editor's id", () => {
    const chord = { id: "a1", ...guessed("G", 0.52, ["C", 0.31]) };
    expect(pickAlternative(chord, 0).id).toBe("a1");
  });

  it("leaves the chord as it is for an index without an alternative", () => {
    const g = guessed("G", 0.52, ["C", 0.31]);
    expect(pickAlternative(g, 3)).toBe(g);
    expect(pickAlternative(read("D"), 0)).toEqual(read("D"));
  });
});

describe("keepChord", () => {
  it("drops the likelihood and the alternatives", () => {
    expect(keepChord(guessed("(C)", 0.31, ["G", 0.52]))).toEqual(read("(C)"));
  });

  it("leaves a chord without alternatives as it is", () => {
    expect(keepChord(read("D7"))).toEqual(read("D7"));
  });
});

describe("hasAlternatives", () => {
  it("tells a chord with alternatives from one without", () => {
    expect(hasAlternatives(guessed("G", 0.5, ["C", 0.3]))).toBe(true);
    expect(hasAlternatives(read("G"))).toBe(false);
  });
});

describe("byLikelihood", () => {
  it("puts the most likely first", () => {
    const { alternatives } = guessed("C", 0.31, ["Em", 0.12], ["G", 0.52]);
    expect(byLikelihood(alternatives ?? []).map((a) => a.root)).toEqual([
      "G",
      "E",
    ]);
  });
});
