import type { ChordSheet, Line } from "chordsheet";
import {
  linesOf,
  lyrics,
  type Reference,
  type Variant,
} from "../../harness/audio-model";
import { match } from "./align";
import { placement } from "./score";
import type { Rule } from "./chords";

function item<T>(values: T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw new Error("Invalid occurrence");
  return value;
}

// Minimum edit distance with a trace back to the paired occurrences.
function align<T>(want: T[], got: T[], cost: (a: T, b: T) => number) {
  const width = got.length + 1;
  const steps = new Uint8Array((want.length + 1) * width);
  let row = Array.from({ length: width }, (_, i) => i);
  for (const [i, a] of want.entries()) {
    const next = [i + 1];
    for (const [j, b] of got.entries()) {
      const pair = item(row, j) + cost(a, b);
      const drop = item(row, j + 1) + 1;
      const add = item(next, j) + 1;
      const best = Math.min(pair, drop, add);
      next.push(best);
      steps[(i + 1) * width + j + 1] =
        best === pair ? 0 : best === drop ? 1 : 2;
    }
    row = next;
  }
  const pairs: [number, number][] = [];
  let i = want.length,
    j = got.length;
  while (i && j) {
    const step = steps[i * width + j];
    if (step === 1) i--;
    else if (step === 2) j--;
    else pairs.push([--i, --j]);
  }
  return { pairs: pairs.reverse(), errors: item(row, got.length) };
}

function words(text: string) {
  return Array.from(text.toLowerCase().matchAll(/\p{L}+/gu), (m) => m[0]);
}

function lineCost(a: string, b: string) {
  const x = words(a).join(" "),
    y = words(b).join(" ");
  if (x === y) return 0;
  const { errors } = align(Array.from(x), Array.from(y), (u, v) =>
    Number(u !== v),
  );
  const fraction = errors / Math.max(x.length, y.length);
  return fraction <= 0.5 ? fraction * 2 : Infinity;
}

// Indices in added refer to sung output lines. Only compare lines inserted
// in the same gap between supplied lines, including at either end.
export function recover(
  ref: Reference,
  variant: Variant,
  sung: Line[],
  added: number[],
) {
  const original = linesOf(ref.sheet);
  const indices = lyrics(ref, variant).occurrences;
  const supplied = new Set(indices.map((i) => item(original, i).text.trim()));
  const recovered = new Map<number, number>();
  const counts = {
    exact: { recovered: 0, missing: 0 },
    varied: { recovered: 0, missing: 0 },
  };
  const kind = (i: number) =>
    supplied.has(item(original, i).text.trim()) ? "exact" : "varied";
  let cursor = 0,
    prev = -1;
  for (const n of [...indices, original.length]) {
    const gap: number[] = [];
    while (++prev < n) if (item(original, prev).text.trim()) gap.push(prev);
    const inserted: number[] = [];
    while (cursor < sung.length && added.includes(cursor))
      inserted.push(cursor++);
    const { pairs } = align(gap, inserted, (a, b) =>
      lineCost(item(original, a).text, item(sung, b).text),
    );
    for (const [i, j] of pairs) recovered.set(item(gap, i), item(inserted, j));
    for (const i of gap)
      counts[kind(i)][recovered.has(i) ? "recovered" : "missing"]++;
    if (
      n < original.length &&
      sung[cursor++]?.text.trim() !== item(original, n).text.trim()
    )
      throw new Error("Supplied lyrics changed");
  }
  if (cursor !== sung.length || sung.length !== indices.length + added.length)
    throw new Error("Invalid added lines");
  return { counts, extra: added.length - recovered.size, recovered, kind };
}

export function wordErrors(a: string, b: string) {
  const want = words(a);
  return {
    words: want.length,
    errors: align(want, words(b), (x, y) => Number(x !== y)).errors,
  };
}

// Compare letter positions after a word was inserted or dropped. A chord
// on an unmatched letter cannot earn a hit, even at the end of the line.
function project(want: Line, got: Line): Line {
  const text = want.text.trim();
  const { pairs } = align(text.split(""), got.text.split(""), (x, y) =>
    Number(x !== y),
  );
  const positions = new Map(pairs.map(([i, j]) => [j, i]));
  positions.set(got.text.length, text.length);
  return {
    text,
    chords: got.chords.map((c) => ({
      ...c,
      at: positions.get(c.at) ?? text.length + 1,
    })),
  };
}

export function measureRepeats(
  ref: Reference,
  variant: Variant,
  sheet: ChordSheet,
  added: number[],
  syllables: number[][],
) {
  const original = linesOf(ref.sheet);
  const all = lyrics(ref, "complete").occurrences;
  if (all.length !== syllables.length)
    throw new Error("Missing reference syllables");
  const sung = linesOf(sheet).filter((l) => l.text.trim());
  const { counts, extra, recovered, kind } = recover(ref, variant, sung, added);
  const passages = { whole: 0, partial: 0, missed: 0 };
  let length = 0,
    found = 0;
  for (const i of [...all, -1]) {
    if (variant === "missing" && ref.omit.includes(i)) {
      length++;
      if (recovered.has(i)) found++;
    } else if (length) {
      passages[found === length ? "whole" : found ? "partial" : "missed"]++;
      length = found = 0;
    }
  }
  // Identical passes can yield the same final text in different gaps.
  // Count exact lines in order, regardless of which copy was supplied.
  const same = align(
    all.map((i) => item(original, i)),
    sung,
    (want, got) => (want.text.trim() === got.text.trim() ? 0 : Infinity),
  ).pairs.length;
  const text = { missing: all.length - same, extra: sung.length - same };
  const errors = {
    exact: { words: 0, errors: 0 },
    varied: { words: 0, errors: 0 },
  };
  const restored: Line[] = [];
  for (const [i, j] of recovered) {
    const line = item(original, i),
      got = item(sung, j);
    const score = wordErrors(line.text, got.text);
    const bucket = errors[kind(i)];
    bucket.words += score.words;
    bucket.errors += score.errors;
    restored.push(project(line, got));
  }
  let n = 0;
  const retained = linesOf(sheet).filter(
    (l) => !l.text.trim() || !added.includes(n++),
  );
  function measure(rule: Rule) {
    function hits(lines: Line[], omit: number[]) {
      const selected = { ...ref, omit };
      const cuts = syllables.filter((_, i) => !omit.includes(item(all, i)));
      const { pairs } = match(
        selected,
        { ...sheet, sections: [{ lines }] },
        rule,
        "missing",
        cuts,
        true,
      );
      const { hits, referenceSung, importedSung } = placement(pairs);
      return { hits, referenceSung, importedSung };
    }
    return {
      retained: hits(retained, variant === "missing" ? ref.omit : []),
      recovered: hits(
        restored,
        all.filter((i) => !recovered.has(i)),
      ),
    };
  }
  return {
    counts,
    extra,
    passages,
    text,
    errors,
    simplified: measure("simplified"),
    exact: measure("exact"),
  };
}
