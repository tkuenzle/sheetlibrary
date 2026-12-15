import type { MarkedChord } from "./chord-mark";
import type { ChordSymbol } from "./chord-symbol";

// Chord alternatives: other chords that are likely at a chord's spot, such as
// the guesses of an import from a recording. Only chords the import is unsure
// of get them, and the editor highlights those until the person keeps one.
// See openspec/specs/chord-sheet-model.

// Another chord that is likely at the spot, with how likely it is, from 0 to
// 1. It has no mark: the mark belongs to the spot, so it stays with the chord
// shown.
export interface Alternative extends ChordSymbol {
  likelihood: number;
}

// A chord with its alternatives, if it has any. `likelihood` is how likely
// the chord itself is. Both are there, or both are left out.
export interface GuessedChord extends MarkedChord {
  likelihood?: number;
  alternatives?: Alternative[];
}

export function hasAlternatives(chord: GuessedChord): boolean {
  return (chord.alternatives?.length ?? 0) > 0;
}

// The chord with the alternative at `index` in its place: the chord takes the
// alternative's parts and likelihood and keeps its mark, and the chord it
// replaced takes the alternative's place in the list.
export function pickAlternative<T extends GuessedChord>(
  chord: T,
  index: number,
): T {
  const alternatives = chord.alternatives ?? [];
  const picked = alternatives[index];
  if (!picked || chord.likelihood === undefined) return chord;
  const replaced: Alternative = {
    ...parts(chord),
    likelihood: chord.likelihood,
  };
  const next: T = {
    ...chord,
    likelihood: picked.likelihood,
    alternatives: alternatives.map((alternative, i) =>
      i === index ? replaced : alternative,
    ),
  };
  delete next.suffix;
  delete next.bass;
  return { ...next, ...parts(picked) };
}

// The chord without its alternatives: the person keeps it as it is.
export function keepChord<T extends GuessedChord>(chord: T): T {
  const kept = { ...chord };
  delete kept.likelihood;
  delete kept.alternatives;
  return kept;
}

// The alternatives, the most likely first.
export function byLikelihood<T extends Alternative>(alternatives: T[]): T[] {
  return [...alternatives].sort((a, b) => b.likelihood - a.likelihood);
}

// A chord's root, suffix and bass, without the parts it doesn't have.
function parts({ root, suffix, bass }: ChordSymbol): ChordSymbol {
  return {
    root,
    ...(suffix === undefined ? {} : { suffix }),
    ...(bass === undefined ? {} : { bass }),
  };
}
