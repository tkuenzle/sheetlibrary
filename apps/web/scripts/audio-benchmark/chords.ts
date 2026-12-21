import { type ChordSheet, type ChordSymbol, pitchOf } from "chordsheet";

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
// Each sheet starts afresh at its section boundaries. Also respect the
// reviewed boundaries when an importer has joined sections or missed a break.
export function repeats(
  reference: ChordSheet,
  imported: ChordSheet,
  rule: Rule,
  omitted = new Set<number>(),
  excluded = new Set<number>(),
) {
  const restart = new Set<number>(); // Sung occurrences in the supplied input.
  let row = 0,
    sung = 0;
  for (const section of reference.sections) {
    restart.add(sung);
    for (const line of section.lines) {
      const n = row++;
      if (!line.text.trim() || omitted.has(n)) {
        restart.add(sung);
        continue;
      }
      if (excluded.has(n)) {
        restart.add(sung);
        restart.add(sung + 1);
      }
      sung++;
    }
  }

  function scan(sheet: ChordSheet, skip?: Set<number>) {
    const repeated = new Set<number>();
    let index = 0,
      occurrence = 0,
      lineNumber = 0;
    for (const section of sheet.sections) {
      let previous: string | undefined;
      let singing = false;
      for (const line of section.lines) {
        if (skip?.has(lineNumber++)) {
          index += line.chords.length;
          previous = undefined;
          continue;
        }
        const isSung = Boolean(line.text.trim());
        if (singing !== isSung || (isSung && restart.has(occurrence)))
          previous = undefined;
        singing = isSung;
        if (isSung) occurrence++;
        for (const chord of line.chords) {
          const name = symbol(chord, rule);
          if (name === previous) repeated.add(index);
          previous = name;
          index++;
        }
      }
    }
    return repeated;
  }
  return { want: scan(reference, omitted), got: scan(imported) };
}
