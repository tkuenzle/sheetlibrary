// Scores a photo answer against the sheet it should give: 100 when it gives
// exactly that sheet, 0 when fixing it costs as much as typing the sheet
// into an empty one. See openspec/specs/photo-benchmark.
//
// Both sheets are flattened into one stream of words, which are aligned with
// a word-level edit distance. Chords, breaks and labels are compared through
// that alignment, so a misread word or a different line break doesn't throw
// off everything after it.
import { type ChordSheet, writeMarkedChord } from "chordsheet";

// The kinds of mistakes, in the order a report shows them.
export const KINDS = [
  "words",
  "punctuation",
  "chordNames",
  "chordPlaces",
  "sections",
  "lineBreaks",
  "labels",
  "title",
] as const;

export type Kind = (typeof KINDS)[number];

export type ByKind = Record<Kind, number>;

// What one mistake of each kind costs.
export const COSTS = {
  // A word that is wrong, missing or extra.
  word: 1,
  // A word that matches but differs in its punctuation or case.
  punctuation: 0.25,
  // A chord that is wrong, missing or extra.
  chord: 2,
  // A chord with the right name on another syllable of the same line.
  chordPlace: 1,
  sectionBreak: 1,
  lineBreak: 0.25,
  label: 0.25,
  title: 1,
};

// What is scored: a sheet's title and content. An answer may have no title.
export interface Scored {
  title?: string;
  content: ChordSheet;
}

export interface Score {
  // 0 to 100.
  score: number;
  // What the answer's mistakes cost, by kind.
  cost: ByKind;
  // What an empty answer would cost.
  empty: number;
  // The points each kind of mistake took. They add up to 100 minus the
  // score, unless the score was kept from going below 0.
  lost: ByKind;
}

export function scoreAnswer(expected: Scored, answer: Scored): Score {
  const cost = mistakes(expected, answer);
  const empty = total(mistakes(expected, { content: emptySheet(expected) }));
  const lost = byKind((kind) => (empty === 0 ? 0 : (100 * cost[kind]) / empty));
  const raw = empty === 0 ? (total(cost) === 0 ? 100 : 0) : 100 - total(lost);
  return { score: Math.min(100, Math.max(0, raw)), cost, empty, lost };
}

function emptySheet(sheet: Scored): ChordSheet {
  return { ...sheet.content, sections: [] };
}

function byKind(value: (kind: Kind) => number): ByKind {
  return Object.fromEntries(KINDS.map((kind) => [kind, value(kind)])) as ByKind;
}

export function total(costs: ByKind): number {
  return KINDS.reduce((sum, kind) => sum + costs[kind], 0);
}

// What the answer's mistakes cost, by kind.
export function mistakes(expected: Scored, answer: Scored): ByKind {
  const want = flatten(expected.content);
  const got = flatten(answer.content);
  const alignment = align(want.words, got.words);
  return {
    ...wordCosts(want, got, alignment),
    ...chordCosts(want, got, alignment),
    ...breakCosts(want, got, alignment),
    labels: labelCost(want, got, alignment),
    title: same(expected.title, answer.title) ? 0 : COSTS.title,
  };
}

function same(a: string | undefined, b: string | undefined): boolean {
  return (
    (a ?? "").normalize("NFC").trim() === (b ?? "").normalize("NFC").trim()
  );
}

// A sheet as one stream of words, with its chords, breaks and labels.

interface Word {
  // As written, with the punctuation around it.
  text: string;
  // Without the punctuation around it, in lower case: what alignment
  // compares.
  key: string;
  line: number;
  section: number;
}

interface FlatChord {
  name: string;
  line: number;
  section: number;
  // Chords at the same spot: on the same word at the same offset, or on
  // lines with only chords between the same two words.
  spot: string;
  // The word the chord is on, or after, and how far along: for finding the
  // nearest chord.
  position: number;
  // On a line with only chords: its place among the chords since the last
  // word.
  order: number;
}

interface Flat {
  words: Word[];
  chords: FlatChord[];
  // The words that end a line or a section, not counting the last word.
  lineEnds: Set<number>;
  sectionEnds: Set<number>;
  labels: (string | undefined)[];
  // For each word index, the line with only chords that comes right after
  // it (-1 for the start), so chords put there by an answer find their line.
  chordLines: Map<number, number>;
}

// The punctuation around a word.
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function flatten(sheet: ChordSheet): Flat {
  const flat: Flat = {
    words: [],
    chords: [],
    lineEnds: new Set(),
    sectionEnds: new Set(),
    labels: [],
    chordLines: new Map(),
  };
  let lineIndex = 0;
  let order = 0;
  sheet.sections.forEach((section, sectionIndex) => {
    flat.labels.push(section.label);
    for (const line of section.lines) {
      const text = line.text.normalize("NFC");
      const words: { index: number; start: number; end: number }[] = [];
      for (const match of text.matchAll(/\S+/g)) {
        const key = match[0].replace(EDGES, "").toLowerCase();
        // A token of punctuation only, such as a dash, isn't a word.
        if (key === "") continue;
        words.push({
          index: flat.words.length,
          start: match.index,
          end: match.index + match[0].length,
        });
        flat.words.push({
          text: match[0],
          key,
          line: lineIndex,
          section: sectionIndex,
        });
      }
      const last = words.at(-1);
      if (last) {
        flat.lineEnds.add(last.index);
        order = 0;
      }
      const gap = flat.words.length - 1;
      if (!last && !flat.chordLines.has(gap))
        flat.chordLines.set(gap, lineIndex);
      for (const chord of line.chords) {
        const name = writeMarkedChord(chord);
        const base = { name, line: lineIndex, section: sectionIndex };
        const word =
          words.find((candidate) => chord.at <= candidate.end) ?? last;
        if (word) {
          const offset = Math.min(
            Math.max(0, chord.at - word.start),
            word.end - word.start,
          );
          flat.chords.push({
            ...base,
            spot: `w${String(word.index)}:${String(offset)}`,
            position: word.index + offset / 1000,
            order: 0,
          });
        } else {
          flat.chords.push({
            ...base,
            spot: `g${String(gap)}`,
            position: gap + 0.5 + order / 1000,
            order,
          });
          order++;
        }
      }
      lineIndex++;
    }
    if (flat.words.length > 0 && flat.words.at(-1)?.section === sectionIndex) {
      flat.sectionEnds.add(flat.words.length - 1);
    }
  });
  const lastWord = flat.words.length - 1;
  flat.lineEnds.delete(lastWord);
  flat.sectionEnds.delete(lastWord);
  return flat;
}

// The alignment of the answer's words with the expected ones.

interface Alignment {
  // For each expected word, the answer word aligned with it, or -1.
  toAnswer: Int32Array;
  // For each answer word, the expected word aligned with it, or -1.
  toExpected: Int32Array;
  // For each answer word, the expected word it is at or after: its aligned
  // word, or for an extra word, the expected word before it. -1 before the
  // first.
  at: Int32Array;
}

// A word-level edit distance, where a substituted word stays aligned so
// that the chords on it can still be compared.
function align(want: Word[], got: Word[]): Alignment {
  const n = want.length;
  const m = got.length;
  const width = m + 1;
  const distance = new Int32Array((n + 1) * width);
  for (let i = 0; i <= n; i++) distance[i * width] = i;
  for (let j = 0; j <= m; j++) distance[j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const substitute =
        (distance[(i - 1) * width + j - 1] ?? 0) +
        (want[i - 1]?.key === got[j - 1]?.key ? 0 : 1);
      const remove = (distance[(i - 1) * width + j] ?? 0) + 1;
      const insert = (distance[i * width + j - 1] ?? 0) + 1;
      distance[i * width + j] = Math.min(substitute, remove, insert);
    }
  }
  const toAnswer = new Int32Array(n).fill(-1);
  const toExpected = new Int32Array(m).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const here = distance[i * width + j] ?? 0;
    const step = want[i - 1]?.key === got[j - 1]?.key ? 0 : 1;
    if (here === (distance[(i - 1) * width + j - 1] ?? 0) + step) {
      toAnswer[i - 1] = j - 1;
      toExpected[j - 1] = i - 1;
      i--;
      j--;
    } else if (here === (distance[(i - 1) * width + j] ?? 0) + 1) {
      i--;
    } else {
      j--;
    }
  }
  const at = new Int32Array(m);
  let previous = -1;
  for (let k = 0; k < m; k++) {
    const aligned = toExpected[k] ?? -1;
    if (aligned !== -1) previous = aligned;
    at[k] = previous;
  }
  return { toAnswer, toExpected, at };
}

function wordCosts(
  want: Flat,
  got: Flat,
  alignment: Alignment,
): Pick<ByKind, "words" | "punctuation"> {
  let words = 0;
  let punctuation = 0;
  want.words.forEach((word, i) => {
    const j = alignment.toAnswer[i] ?? -1;
    const other = got.words[j];
    if (!other) words += COSTS.word;
    else if (other.key !== word.key) words += COSTS.word;
    else if (other.text !== word.text) punctuation += COSTS.punctuation;
  });
  for (const j of alignment.toExpected) if (j === -1) words += COSTS.word;
  return { words, punctuation };
}

// An answer chord moved into the expected sheet's words, so its spot,
// position and line can be compared with the expected chords.
function placeChord(
  chord: FlatChord,
  want: Flat,
  alignment: Alignment,
): FlatChord {
  const spot = /^([wg])(-?\d+)(?::(\d+))?$/.exec(chord.spot);
  const index = Number(spot?.[2]);
  if (spot?.[1] === "w") {
    const aligned = alignment.toExpected[index] ?? -1;
    const at = alignment.at[index] ?? -1;
    const offset = Number(spot[3]);
    return {
      ...chord,
      // A chord on an extra word has no spot in the expected sheet.
      spot:
        aligned === -1
          ? `x${chord.spot}`
          : `w${String(aligned)}:${String(offset)}`,
      position: aligned === -1 ? at + 0.5 : aligned + offset / 1000,
      line: want.words[at]?.line ?? -1,
    };
  }
  const gap = index === -1 ? -1 : (alignment.at[index] ?? -1);
  return {
    ...chord,
    spot: `g${String(gap)}`,
    position: gap + 0.5 + chord.order / 1000,
    line: want.chordLines.get(gap) ?? want.words[gap]?.line ?? -1,
  };
}

function chordCosts(
  want: Flat,
  got: Flat,
  alignment: Alignment,
): Pick<ByKind, "chordNames" | "chordPlaces"> {
  const answer = got.chords.map((chord) => placeChord(chord, want, alignment));
  const expectedLeft = new Set(want.chords.keys());
  const answerLeft = new Set(answer.keys());

  // Hits: the same chord at the same spot, in order.
  const spots = new Set(want.chords.map((chord) => chord.spot));
  for (const spot of spots) {
    const a = [...expectedLeft].filter((k) => want.chords[k]?.spot === spot);
    const b = [...answerLeft].filter((k) => answer[k]?.spot === spot);
    for (const [x, y] of commonChords(
      a.map((k) => want.chords[k]?.name ?? ""),
      b.map((k) => answer[k]?.name ?? ""),
    )) {
      expectedLeft.delete(a[x] ?? -1);
      answerLeft.delete(b[y] ?? -1);
    }
  }

  // Pairs each chord left with the nearest answer chord left in the same
  // line that `fits`, and returns how many were paired.
  function pairNearest(fits: (a: FlatChord, b: FlatChord) => boolean): number {
    let paired = 0;
    for (const k of [...expectedLeft]) {
      const chord = want.chords[k];
      if (!chord) continue;
      let best = -1;
      let bestDistance = Infinity;
      for (const l of answerLeft) {
        const other = answer[l];
        if (other?.line !== chord.line || !fits(chord, other)) continue;
        const distance = Math.abs(other.position - chord.position);
        if (distance < bestDistance) {
          best = l;
          bestDistance = distance;
        }
      }
      if (best !== -1) {
        expectedLeft.delete(k);
        answerLeft.delete(best);
        paired++;
      }
    }
    return paired;
  }

  // The right chord on another syllable of the line.
  const moved = pairNearest((a, b) => a.name === b.name);
  // A wrong chord in the line: one mistake, not a missing and an extra one.
  const wrong = pairNearest(() => true);
  const missing = expectedLeft.size + answerLeft.size;
  return {
    chordNames: (wrong + missing) * COSTS.chord,
    chordPlaces: moved * COSTS.chordPlace,
  };
}

// The pairs of indexes of a longest common run of chord names, in order.
function commonChords(a: string[], b: string[]): [number, number][] {
  const width = b.length + 1;
  const length = new Int32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      length[i * width + j] =
        a[i] === b[j]
          ? (length[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(
              length[(i + 1) * width + j] ?? 0,
              length[i * width + j + 1] ?? 0,
            );
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (
      (length[(i + 1) * width + j] ?? 0) >= (length[i * width + j + 1] ?? 0)
    ) {
      i++;
    } else {
      j++;
    }
  }
  return pairs;
}

function breakCosts(
  want: Flat,
  got: Flat,
  alignment: Alignment,
): Pick<ByKind, "sections" | "lineBreaks"> {
  const differing = (expected: Set<number>, answer: Set<number>) => {
    const moved = new Set([...answer].map((j) => alignment.at[j] ?? -1));
    let count = 0;
    for (const i of expected) if (!moved.has(i)) count++;
    for (const i of moved) if (!expected.has(i)) count++;
    return count;
  };
  return {
    sections: differing(want.sectionEnds, got.sectionEnds) * COSTS.sectionBreak,
    lineBreaks: differing(want.lineEnds, got.lineEnds) * COSTS.lineBreak,
  };
}

// Pairs each expected section with the answer section holding most of its
// words and chords, and counts the labels that differ. A section with
// nothing in the answer counts as having no label there.
function labelCost(want: Flat, got: Flat, alignment: Alignment): number {
  const votes = want.labels.map(() => new Map<number, number>());
  const vote = (section: number, answerSection: number | undefined) => {
    if (answerSection === undefined) return;
    const counts = votes[section];
    counts?.set(answerSection, (counts.get(answerSection) ?? 0) + 1);
  };
  want.words.forEach((word, i) => {
    vote(word.section, got.words[alignment.toAnswer[i] ?? -1]?.section);
  });
  // Sections with only chords, such as an intro, are paired by their chords.
  const answer = got.chords.map((chord) => placeChord(chord, want, alignment));
  for (const chord of want.chords) {
    const match = answer.findIndex(
      (other) => other.spot === chord.spot && other.name === chord.name,
    );
    vote(chord.section, got.chords[match]?.section);
  }
  let cost = 0;
  want.labels.forEach((label, section) => {
    let best: number | undefined;
    let bestCount = 0;
    for (const [answerSection, count] of votes[section] ?? []) {
      if (count > bestCount) {
        best = answerSection;
        bestCount = count;
      }
    }
    const other = best === undefined ? undefined : got.labels[best];
    if (!same(label, other)) cost += COSTS.label;
  });
  return cost;
}
