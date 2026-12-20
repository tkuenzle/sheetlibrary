import {
  type ChordSheet,
  type Section,
  checkSheet,
  keepChord,
} from "chordsheet";

export interface Reference {
  id: string;
  set: "tuning" | "test";
  sheet: ChordSheet;
  // Zero-based line occurrences across sections, including instrumental lines.
  unsure: number[];
  omit: number[];
  reviewed: boolean;
}

export function seed(
  id: string,
  sheet: ChordSheet,
  set: Reference["set"],
): Reference {
  const copy = structuredClone(sheet);
  for (const section of copy.sections) {
    for (const line of section.lines) line.chords = line.chords.map(keepChord);
  }
  return { id, set, sheet: copy, unsure: [], omit: [], reviewed: false };
}

export function linesOf(sheet: ChordSheet) {
  return sheet.sections.flatMap((section) => section.lines);
}

export function instrumental(section: Section): Section {
  return {
    lines: section.lines
      .filter((line) => line.chords.length > 0)
      .map((line) => ({
        text: "",
        chords: line.chords.map((chord) => ({ ...keepChord(chord), at: 0 })),
      })),
  };
}

export type Variant = "complete" | "missing";
export type Cues = Record<number, [number, number]>;

export function lyrics(ref: Reference, variant: Variant) {
  const occurrences: number[] = [];
  const blocks: string[] = [];
  let index = 0;
  for (const section of ref.sheet.sections) {
    const lines: string[] = [];
    for (const line of section.lines) {
      const i = index++;
      if (!line.text.trim() || (variant === "missing" && ref.omit.includes(i)))
        continue;
      lines.push(line.text.trim());
      occurrences.push(i);
    }
    if (lines.length) {
      if (section.label) lines.unshift(`[${section.label}]`);
      blocks.push(lines.join("\n"));
    }
  }
  return { text: blocks.join("\n\n"), occurrences };
}

export function checkReference(ref: Reference, id: string) {
  if (
    ref.id !== id ||
    !["test", "tuning"].includes(ref.set) ||
    typeof ref.reviewed !== "boolean" ||
    checkSheet(ref.sheet).length
  ) {
    throw new Error("Invalid audio reference");
  }
  const lines = linesOf(ref.sheet);
  for (const list of [ref.unsure, ref.omit]) {
    if (
      !Array.isArray(list) ||
      list.some((i) => !Number.isInteger(i) || !lines[i])
    ) {
      throw new Error("Invalid line selection");
    }
  }
  if (
    ref.omit.some((i) => !lines[i]?.text.trim()) ||
    (ref.reviewed && !lyrics(ref, "missing").occurrences.length)
  ) {
    throw new Error("Select sung repeats only and keep at least one line");
  }
  return ref;
}
