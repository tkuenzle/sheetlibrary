import { type ChordSheet, type ChordSymbol, pitchOf } from "chordsheet";
import { linesOf } from "../../harness/audio-model";

export type Rule = "exact" | "simplified";

// The sheet parser has already expanded aliases. Keep alterations to the
// fifth: the fifth of Bm7b5 is what makes its underlying triad diminished.
function triad(suffix: string) {
  const quality = /^(dim|aug|m(?!aj)|5)/.exec(suffix)?.[0] ?? "";
  const sus = /sus[24]/.exec(suffix)?.[0] ?? "";
  const fifth = /[b#]5/.exec(suffix)?.[0] ?? "";
  if (!sus && quality === "m" && fifth === "b5") return "dim";
  if (!sus && !quality && fifth === "#5") return "aug";
  return quality + sus + fifth;
}

export function symbol(chord: ChordSymbol, rule: Rule) {
  const { root, suffix = "", bass } = chord;
  return rule === "exact"
    ? [pitchOf(root), suffix, pitchOf(bass ?? root)].join(":")
    : [pitchOf(root), triad(suffix)].join(":");
}

// Keep original chord indices for the guesses and the unedited comparison.
// A held chord counts once, even across breaks and sections. Start afresh
// after a skipped passage, also where the importer missed its boundaries.
// When only sung lines are judged, a break is a skipped passage too.
export function repeats(
  reference: ChordSheet,
  imported: ChordSheet,
  rule: Rule,
  omitted = new Set<number>(),
  excluded = new Set<number>(),
  sungOnly = false,
) {
  const restart = new Set<number>(); // Sung occurrences in the supplied input.
  let sung = 0;
  for (const [n, line] of linesOf(reference).entries()) {
    const isSung = Boolean(line.text.trim());
    if (omitted.has(n) || excluded.has(n) || (sungOnly && !isSung))
      restart.add(sung);
    if (!isSung || omitted.has(n)) continue;
    sung++;
    if (excluded.has(n)) restart.add(sung);
  }

  function scan(sheet: ChordSheet, skip?: Set<number>) {
    const repeated = new Set<number>();
    let index = 0,
      occurrence = 0;
    let previous: string | undefined;
    for (const [n, line] of linesOf(sheet).entries()) {
      if (skip?.has(n)) {
        index += line.chords.length;
        previous = undefined;
        continue;
      }
      const isSung = Boolean(line.text.trim());
      if (isSung ? restart.has(occurrence) : sungOnly) previous = undefined;
      if (isSung) occurrence++;
      for (const chord of line.chords) {
        const name = symbol(chord, rule);
        if (name === previous) repeated.add(index);
        previous = name;
        index++;
      }
      if (sungOnly && !isSung) previous = undefined;
    }
    return repeated;
  }
  return { want: scan(reference, omitted), got: scan(imported) };
}
