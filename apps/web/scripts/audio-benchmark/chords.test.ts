import { readChord } from "chordsheet";
import { expect, it } from "vitest";
import { symbol, type Rule } from "./chords";

function name(token: string, rule: Rule) {
  const chord = readChord(token);
  if (!chord) throw new Error(token);
  return symbol(chord, rule);
}

it.each([
  ["D#-7/A#", "Ebmin7/Bb"],
  ["CΔ7", "Cmaj7"],
])("accepts %s as %s", (a, b) => {
  expect(name(a, "exact")).toBe(name(b, "exact"));
  expect(name(a, "simplified")).toBe(name(b, "simplified"));
});
it.each([
  ["G7", "G"],
  ["C/E", "C"],
  ["Am7", "Am"],
  ["Bm7b5", "Bdim"],
  ["C7#5", "Caug"],
  ["Cmaj7", "C"],
])("simplifies %s to %s", (a, b) => {
  expect(name(a, "exact")).not.toBe(name(b, "exact"));
  expect(name(a, "simplified")).toBe(name(b, "simplified"));
});
it("keeps different triads separate", () => {
  const names = ["D", "Dm", "Ddim", "Daug", "Dsus4", "Dsus2", "D5", "A"];
  expect(new Set(names.map((n) => name(n, "simplified"))).size).toBe(
    names.length,
  );
});
