import type { GuessedChord } from "./alternatives";
import { readMarkedChord } from "./chord-mark";
import type { ChordSheet, Line, Section } from "./sheet";

export function sheet(...sections: Section[]): ChordSheet {
  return { format: "chordsheet", version: 1, sections };
}

export function section(...lines: Line[]): Section {
  return { lines };
}

export function labeled(label: string, ...lines: Line[]): Section {
  return { label, lines };
}

// A line with chords given as [at, chord text] pairs.
export function line(text: string, ...chords: [number, string][]): Line {
  return {
    text,
    chords: chords.map(([at, chord]) => ({ at, ...read(chord) })),
  };
}

// A chord with its likelihood and alternatives, each given as [chord text,
// likelihood], such as guessed("G", 0.52, ["C", 0.31], ["Em", 0.12]).
export function guessed(
  chord: string,
  likelihood: number,
  ...alternatives: [string, number][]
): GuessedChord {
  return {
    ...read(chord),
    likelihood,
    alternatives: alternatives.map(([text, likelihood]) => ({
      ...read(text),
      likelihood,
    })),
  };
}

// Reads chord text, such as "Am" or "(C)", and throws when it isn't a chord,
// so a typo in a test fails loudly.
export function read(chord: string) {
  const symbol = readMarkedChord(chord);
  if (!symbol) throw new Error(`Not a chord: ${chord}`);
  return symbol;
}
