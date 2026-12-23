import type { ChordSheet, Line } from "chordsheet";
import {
  linesOf,
  lyrics,
  type Reference,
  type Variant,
} from "../../harness/audio-model";
import { repeats, type Rule, symbol } from "./chords";

export interface Change {
  name: string;
  index: number; // Position in the original guesses, before filtering.
  line: number;
  at: number;
  syllable: number;
  sung: boolean;
  // Playing order: a gap has the number of sung lines before it, and the
  // sung line after gap n is at n + 0.5.
  place: number;
}
export interface Pair {
  want?: Change;
  got?: Change;
}

interface Cost {
  edits: number;
  moves: number;
  distance: number;
}
const zero = { edits: 0, moves: 0, distance: 0 };
function better(a: Cost, b: Cost) {
  return (
    (a.edits - b.edits || a.moves - b.moves || a.distance - b.distance) < 0
  );
}

// Keep only two cost rows. One byte per cell records the path back.
function align(want: Change[], got: Change[]): Pair[] {
  const width = got.length + 1;
  const path = new Uint8Array((want.length + 1) * width);
  let row = Array.from({ length: width }, (_, edits) => ({ ...zero, edits }));
  for (const [i, a] of want.entries()) {
    const before = row;
    row = [{ ...zero, edits: i + 1 }];
    for (const [j, b] of got.entries()) {
      const prev = before[j] ?? zero;
      let best = {
        edits: prev.edits + Number(a.name !== b.name),
        moves: prev.moves + Number(a.line !== b.line || a.at !== b.at),
        distance: prev.distance + Math.abs(a.syllable - b.syllable),
      };
      let step = 0;
      const remove = { ...(before[j + 1] ?? zero) };
      remove.edits++;
      const add = { ...(row[j] ?? zero) };
      add.edits++;
      if (better(remove, best)) {
        best = remove;
        step = 1;
      }
      if (better(add, best)) {
        best = add;
        step = 2;
      }
      row.push(best);
      path[(i + 1) * width + j + 1] = step;
    }
  }
  const pairs: Pair[] = [];
  let i = want.length,
    j = got.length;
  while (i || j) {
    const step = i === 0 ? 2 : j === 0 ? 1 : path[i * width + j];
    pairs.push({
      want: step === 2 ? undefined : want[--i],
      got: step === 1 ? undefined : got[--j],
    });
  }
  return pairs.reverse();
}

interface Group {
  want: Change[];
  got: Change[];
  pairs: Pair[];
}
function group(want: Change[], got: Change[]): Group {
  return { want, got, pairs: align(want, got) };
}
function cost(groups: Group[]) {
  const { wrong, extra, missing } = edits(groups.flatMap((g) => g.pairs));
  return wrong + extra + missing;
}

// Changes can land just across either end of a break. Pair the run of equal
// chords that touches the boundary on both sides, one sung and one played,
// when that explains the rest at least as well. Updates both sets of groups.
function cross(sung: (Group | undefined)[], gaps: Map<number, Group>) {
  const crossed: Pair[] = [];
  for (const n of Array.from(gaps.keys()).sort((a, b) => a - b)) {
    for (const starts of [true, false]) {
      const gap = gaps.get(n);
      const beside = sung[starts ? n - 1 : n];
      if (!gap || !beside) continue;
      const right = new Set(
        [...beside.pairs, ...gap.pairs]
          .filter(({ want, got }) => want?.name === got?.name)
          .flatMap(({ want, got }) => [want, got]),
      );
      let best: { change: number; groups: Group[]; pairs: Pair[] } | undefined;
      for (const side of ["want", "got"] as const) {
        const line = beside[side].filter(
          (c) => c.place === (starts ? n - 0.5 : n + 0.5),
        );
        const played = gap[side === "want" ? "got" : "want"];
        for (let k = Math.min(line.length, played.length); k > 0; k--) {
          const a = starts ? line.slice(-k) : line.slice(0, k);
          const b = starts ? played.slice(0, k) : played.slice(-k);
          if (a.some((c, i) => c.name !== b[i]?.name)) continue;
          const [want, got] = side === "want" ? [a, b] : [b, a];
          if (want.every((c) => right.has(c))) continue;
          const moved = new Set([...a, ...b]);
          // A break only the import has splits the lines around it, so the
          // other matches stay in playing order too.
          const rest = (
            [
              [beside, (c) => c.place < n],
              [gap, () => true],
              [beside, (c) => c.place > n],
            ] as [Group, (c: Change) => boolean][]
          ).map(([from, keep]) => {
            const left = (c: Change) => keep(c) && !moved.has(c);
            return group(from.want.filter(left), from.got.filter(left));
          });
          const change = cost(rest) - cost([beside, gap]);
          // On a tie, leave an imported chord that is right on its own line.
          if (
            change > 0 ||
            (!change && a.some((c) => got.includes(c) && right.has(c)))
          )
            continue;
          if (best && change >= best.change) continue;
          best = {
            change,
            groups: rest,
            pairs: want.map((c, i) => ({ want: c, got: got[i] })),
          };
        }
      }
      if (!best) continue;
      const [before, inside, after] = best.groups;
      if (inside) gaps.set(n, inside);
      for (const [i, g] of sung.entries())
        if (g === beside) sung[i] = i < n ? before : after;
      crossed.push(...best.pairs);
    }
  }
  return crossed;
}

// Map both readings to the original sung occurrences. Instrumental lines
// are grouped by the gap in which they appear, regardless of line wrapping.
export function match(
  ref: Reference,
  sheet: ChordSheet,
  rule: Rule,
  variant: Variant,
  syllables: number[][],
  retainedOnly = false,
) {
  const printed = linesOf(ref.sheet);
  const { occurrences } = lyrics(ref, variant);
  if (occurrences.length !== syllables.length)
    throw new Error("Missing syllable positions");
  const starts = new Map<number, number[]>();
  const positions = new Map<number, number>();
  let offset = 0;
  for (const [i, n] of occurrences.entries()) {
    const cuts = syllables[i] ?? [];
    starts.set(n, cuts);
    positions.set(n, offset);
    if (!retainedOnly || !ref.omit.includes(n))
      offset += Math.max(1, cuts.length);
  }
  const blocks: Record<"want" | "got", Change[]>[] = [];
  const played = new Map<number, Record<"want" | "got", Change[]>>();
  const blockOf: number[] = []; // By sung line.
  const skipped = { want: 0, got: 0 };
  const unsure = new Set(ref.unsure);
  const omitted = new Set(ref.omit);
  const held = repeats(
    ref.sheet,
    sheet,
    rule,
    variant === "missing" ? omitted : undefined,
    retainedOnly ? new Set([...unsure, ...omitted]) : unsure,
    retainedOnly,
  );
  const repeated = { want: 0, got: 0 };
  const gaps = new Set<number>();
  // A sung match must never jump over a reviewed instrumental. Use the
  // same boundaries even when the import failed to find the break.
  const breaks = new Set<number>();
  let sung = 0;
  for (const [n, line] of printed.entries()) {
    if (!line.text.trim()) {
      breaks.add(sung);
      if (unsure.has(n)) gaps.add(sung);
    }
    if (starts.has(n)) sung++;
  }
  function collect(lines: Line[], side: "want" | "got") {
    let cursor = 0,
      index = 0,
      block = 0;
    for (const [i, line] of lines.entries()) {
      const first = index;
      index += line.chords.length;
      const text = line.text.trim();
      const isSung = Boolean(text);
      if (side === "want" && isSung && !starts.has(i)) continue;
      const gap = cursor;
      const n = isSung ? occurrences[cursor++] : undefined;
      if (isSung && breaks.has(gap)) block++;
      if (isSung && (n === undefined || printed[n]?.text.trim() !== text))
        throw new Error("Unexpected sung line");
      if (retainedOnly && (n === undefined || omitted.has(n))) continue;
      if (n === undefined ? gaps.has(gap) : unsure.has(n)) {
        skipped[side] += line.chords.length;
        if (isSung) block++;
        continue;
      }
      const changes = (n === undefined ? played.get(gap) : blocks[block]) ?? {
        want: [],
        got: [],
      };
      if (n === undefined) played.set(gap, changes);
      else {
        blocks[block] = changes;
        blockOf[gap] = block;
      }
      const cuts = starts.get(n ?? -1) ?? [];
      const base = positions.get(n ?? -1) ?? 0;
      const left = line.text.length - line.text.trimStart().length;
      for (const [j, chord] of line.chords.entries()) {
        if (held[side].has(first + j)) {
          repeated[side]++;
          continue;
        }
        const at = isSung ? Math.max(0, chord.at - left) : changes[side].length;
        const slot =
          at >= text.length
            ? cuts.length
            : Math.max(
                0,
                cuts.findLastIndex((x) => x <= at),
              );
        changes[side].push({
          name: symbol(chord, rule),
          index: first + j,
          line: n ?? -1,
          at,
          syllable: base + slot,
          sung: isSung,
          place: isSung ? gap + 0.5 : gap,
        });
      }
    }
    if (cursor !== occurrences.length) throw new Error("Missing sung line");
  }
  collect(printed, "want");
  collect(linesOf(sheet), "got");
  const aligned = blocks.map(({ want, got }) => group(want, got));
  const lines = occurrences.map((_, i) => aligned[blockOf[i] ?? -1]);
  const gapGroups = new Map(
    Array.from(played, ([n, { want, got }]) => [n, group(want, got)]),
  );
  const crossed = cross(lines, gapGroups);
  const pairs = [...new Set(lines), ...gapGroups.values()]
    .flatMap((g) => g?.pairs ?? [])
    .concat(crossed);
  return { pairs, skipped, repeated };
}

export function edits(pairs: Pair[]) {
  let right = 0,
    wrong = 0,
    extra = 0,
    missing = 0;
  for (const { want, got } of pairs) {
    if (!want) extra++;
    else if (!got) missing++;
    else if (want.name !== got.name) wrong++;
    else right++;
  }
  return { right, wrong, extra, missing };
}
