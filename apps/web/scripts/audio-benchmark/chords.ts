import { type ChordSymbol, pitchOf } from "chordsheet";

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
