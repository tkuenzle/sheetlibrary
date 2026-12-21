import {
  type ChordSheet,
  type Line,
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

export interface Passage {
  // Number of sung lines before this line or instrumental gap.
  index: number;
  sung: boolean;
  original: Line;
  imported: Line;
  detailOnly: boolean;
  cue?: [number, number | null]; // null plays through the outro.
}

export interface Comparison {
  words: string[];
  cues: Cues;
  passages: Passage[];
}

export function sameWords(ref: Reference, comparison: Comparison) {
  const words = linesOf(ref.sheet)
    .map((line) => line.text.trim())
    .filter(Boolean);
  return (
    words.length === comparison.words.length &&
    words.every((text, i) => text === comparison.words[i])
  );
}

// Instrumental rows can be inserted or removed without changing sung indices.
export function passageRows(ref: Reference, { index, sung }: Passage) {
  const { occurrences } = lyrics(ref, "complete");
  const next = occurrences[index] ?? linesOf(ref.sheet).length;
  const start = sung ? next : (occurrences[index - 1] ?? -1) + 1;
  return { start, end: sung ? next + 1 : next };
}

export function addBreak(ref: Reference, passage: Passage, root: string) {
  const { start, end } = passageRows(ref, passage);
  if (start !== end) return;
  let offset = start;
  const sections = ref.sheet.sections;
  const line = { text: "", chords: [{ root, at: 0 }] };
  let i = 0;
  for (const section of sections) {
    if (offset < section.lines.length) break;
    offset -= section.lines.length;
    i++;
  }
  if (offset === 0) sections.splice(i, 0, { lines: [line] });
  else sections[i]?.lines.splice(offset, 0, line);
  for (const field of ["omit", "unsure"] as const)
    ref[field] = ref[field].map((n) => (n >= start ? n + 1 : n));
}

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
