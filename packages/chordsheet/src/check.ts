import { CHORD_MARKS } from "./chord-mark";
import { isNote, readChord } from "./chord-symbol";
import { FORMAT, LABEL_MAX, VERSION } from "./sheet";

// A broken rule and where it is: indexes into sections, their lines and the
// lines' chords. Problems with the whole sheet have no location. A problem
// found by checking a sheet envelope also names the envelope's field.
export interface Problem {
  message: string;
  field?: "id" | "revision" | "title" | "artist" | "content";
  section?: number;
  line?: number;
  chord?: number;
}

type LineProblem = Omit<Problem, "section" | "line">;

// Checks content, for example loaded JSON, against the model's rules and
// returns every problem found. An empty list means the content is a valid
// ChordSheet.
export function checkSheet(content: unknown): Problem[] {
  if (!isRecord(content)) return [{ message: "Content is not an object" }];
  if (content.format !== FORMAT) {
    return [{ message: `Format is not "${FORMAT}"` }];
  }
  // The rules below belong to this version, so other versions stop here.
  if (content.version !== VERSION) {
    return [{ message: `Unknown version: ${JSON.stringify(content.version)}` }];
  }
  if (!Array.isArray(content.sections)) {
    return [{ message: "Sections are not a list" }];
  }
  const problems: Problem[] = [];
  if (content.key !== undefined) {
    for (const message of checkKey(content.key)) problems.push({ message });
  }
  (content.sections as unknown[]).forEach((section, s) => {
    if (!isRecord(section) || !Array.isArray(section.lines)) {
      problems.push({ message: "Section has no list of lines", section: s });
      return;
    }
    if (section.lines.length === 0) {
      problems.push({ message: "Section has no lines", section: s });
    }
    if (section.label !== undefined) {
      for (const message of checkLabel(section.label)) {
        problems.push({ message, section: s });
      }
    }
    (section.lines as unknown[]).forEach((line, l) => {
      for (const problem of checkLine(line)) {
        problems.push({ ...problem, section: s, line: l });
      }
    });
  });
  return problems;
}

// A key's tonic is spelled as a chord's root is.
function checkKey(key: unknown): string[] {
  if (!isRecord(key)) return ["Key is not an object"];
  const problems: string[] = [];
  if (typeof key.tonic !== "string" || !isNote(key.tonic)) {
    problems.push("Key tonic is not a note");
  }
  if (typeof key.minor !== "boolean") {
    problems.push("Key doesn't say whether it is minor");
  }
  return problems;
}

function checkLabel(label: unknown): string[] {
  if (typeof label !== "string") return ["Section label is not text"];
  const problems: string[] = [];
  if (hasLineBreak(label)) problems.push("Section label has a line break");
  if (isBlank(label)) problems.push("Section label is empty");
  if (label.length > LABEL_MAX) {
    problems.push(
      `Section label is longer than ${String(LABEL_MAX)} characters`,
    );
  }
  return problems;
}

function checkLine(line: unknown): LineProblem[] {
  if (
    !isRecord(line) ||
    typeof line.text !== "string" ||
    !Array.isArray(line.chords)
  ) {
    return [{ message: "Line has no text or no list of chords" }];
  }
  const text = line.text;
  const chords = line.chords as unknown[];
  const problems: LineProblem[] = [];
  if (hasLineBreak(text)) {
    problems.push({ message: "Line text has a line break" });
  }
  if (chords.length === 0 && isBlank(text)) {
    problems.push({ message: "Line has no chords and no text" });
  }
  let previous = 0;
  chords.forEach((chord, c) => {
    if (!isRecord(chord) || typeof chord.at !== "number") {
      problems.push({ message: "Chord has no position", chord: c });
      return;
    }
    const { at } = chord;
    for (const message of checkChord(chord)) {
      problems.push({ message, chord: c });
    }
    if (!Number.isInteger(at) || at < 0 || at > text.length) {
      problems.push({
        message: "Chord position is outside the text",
        chord: c,
      });
      return;
    }
    if (splitsSurrogatePair(text, at)) {
      problems.push({ message: "Chord position splits a character", chord: c });
    }
    if (at < previous) {
      problems.push({ message: "Chords are not sorted by position", chord: c });
    }
    previous = at;
  });
  return problems;
}

// A chord's parts must be in the canonical form that `readChord` gives, its
// mark, if it has one, must be a known mark, and its alternatives must follow
// their own rules.
function checkChord(chord: Record<string, unknown>): string[] {
  const { mark } = chord;
  const problems = checkParts(chord, "Chord");
  if (mark !== undefined && !CHORD_MARKS.includes(mark as never)) {
    problems.push("Chord mark is not held or optional");
  }
  problems.push(...checkAlternatives(chord));
  return problems;
}

// The root, suffix and bass of a chord or an alternative.
function checkParts(chord: Record<string, unknown>, what: string): string[] {
  const { root, suffix, bass } = chord;
  const problems: string[] = [];
  if (typeof root !== "string" || !isNote(root)) {
    problems.push(`${what} root is not a note`);
  }
  if (suffix !== undefined && !isCanonicalSuffix(suffix)) {
    problems.push(`${what} suffix is not in canonical form`);
  }
  if (bass !== undefined) {
    if (typeof bass !== "string" || !isNote(bass)) {
      problems.push(`${what} bass is not a note`);
    } else if (bass === root) {
      problems.push(`${what} bass is the same as its root`);
    }
  }
  return problems;
}

// A chord has a likelihood exactly when it has alternatives. Each
// alternative is a chord without a mark, with its own likelihood, and differs
// from the chord and from the other alternatives.
function checkAlternatives(chord: Record<string, unknown>): string[] {
  const { likelihood, alternatives } = chord;
  if (alternatives === undefined) {
    return likelihood === undefined
      ? []
      : ["Chord has a likelihood but no alternatives"];
  }
  if (!Array.isArray(alternatives))
    return ["Chord alternatives are not a list"];
  const problems: string[] = [];
  if (alternatives.length === 0) problems.push("Chord alternatives are empty");
  if (likelihood === undefined) {
    problems.push("Chord has alternatives but no likelihood");
  } else if (!isLikelihood(likelihood)) {
    problems.push("Chord likelihood is not a number from 0 to 1");
  }
  const seen = new Set([partsKey(chord)]);
  for (const alternative of alternatives as unknown[]) {
    if (!isRecord(alternative)) {
      problems.push("Chord alternative is not a chord");
      continue;
    }
    problems.push(...checkParts(alternative, "Chord alternative"));
    if (alternative.mark !== undefined) {
      problems.push("Chord alternative has a mark");
    }
    if (!isLikelihood(alternative.likelihood)) {
      problems.push("Chord alternative likelihood is not a number from 0 to 1");
    }
    const key = partsKey(alternative);
    if (seen.has(key)) {
      problems.push("Chord alternative is the same as another chord there");
    }
    seen.add(key);
  }
  return problems;
}

function isLikelihood(value: unknown): boolean {
  return typeof value === "number" && value >= 0 && value <= 1;
}

// Tells chords apart by their root, suffix and bass.
function partsKey({ root, suffix, bass }: Record<string, unknown>): string {
  return JSON.stringify([root, suffix ?? "", bass ?? ""]);
}

// Reading the suffix after any root gives it back unchanged. An empty suffix
// is left out instead.
function isCanonicalSuffix(suffix: unknown): boolean {
  return (
    typeof suffix === "string" && readChord(`C${suffix}`)?.suffix === suffix
  );
}

// A line without chords must have a character that isn't a space.
export function isBlank(text: string): boolean {
  return text.trim() === "";
}

function hasLineBreak(text: string): boolean {
  return /[\r\n]/.test(text);
}

function splitsSurrogatePair(text: string, at: number): boolean {
  const before = text.charCodeAt(at - 1);
  const after = text.charCodeAt(at);
  return isHighSurrogate(before) && isLowSurrogate(after);
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
