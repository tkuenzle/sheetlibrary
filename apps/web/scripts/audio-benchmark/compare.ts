import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { keepChord, type ChordSheet, type Line } from "chordsheet";
import { readRecording } from "../../app/audio/answer.server";
import {
  checkReference,
  linesOf,
  type Comparison,
  type Cues,
  type Passage,
  type Reference,
} from "../../harness/audio-model";
import { repeats, symbol, type Rule } from "./chords";
import { read, song, write } from "./dataset";
import { saved } from "./run";

// Group instrumental rows by the sung lines on either side. An empty gap
// still matters when just one sheet includes an intro, break or outro.
function split(sheet: ChordSheet, repeated?: Set<number>) {
  const sung: Line[] = [];
  const gaps: Line[] = [{ text: "", chords: [] }];
  let index = 0;
  for (const { text, chords: all } of linesOf(sheet)) {
    const chords = repeated ? all.filter(() => !repeated.has(index++)) : all;
    const trimmed = text.trim();
    if (!trimmed) {
      const gap = gaps[sung.length];
      for (const chord of chords)
        gap?.chords.push({ ...keepChord(chord), at: 0 });
      continue;
    }
    const left = text.length - text.trimStart().length;
    sung.push({
      text: trimmed,
      chords: chords.map((c) => ({
        ...keepChord(c),
        at: Math.max(0, c.at - left),
      })),
    });
    gaps.push({ text: "", chords: [] });
  }
  return { sung, gaps };
}

function same(a: Line, b: Line, rule: Rule) {
  return (
    a.chords.length === b.chords.length &&
    a.chords.every((c, i) => {
      const other = b.chords[i];
      return c.at === other?.at && symbol(c, rule) === symbol(other, rule);
    })
  );
}

function gapCue(cues: Cues, i: number, count: number): Passage["cue"] {
  const before = cues[i - 1];
  const after = cues[i];
  if ((i && !before) || (i < count && !after)) return;
  const end = after?.[0] ?? null;
  // Alignment sometimes stretches the last word across the entire break.
  const start =
    before && end !== null && before[1] >= end - 1
      ? before[0]
      : (before?.[1] ?? 0);
  return [start, end];
}

export function compare(
  sheet: ChordSheet,
  content: ChordSheet,
  cues: Cues,
  unsure: number[] = [],
): Comparison {
  const a = split(sheet);
  const b = split(content);
  function agreements(rule: Rule) {
    const held = repeats(sheet, content, rule, undefined, new Set(unsure));
    const want = split(sheet, held.want);
    const got = split(content, held.got);
    return (sung: boolean, index: number) => {
      const left = (sung ? want.sung : want.gaps)[index];
      const right = (sung ? got.sung : got.gaps)[index];
      return !!left && !!right && same(left, right, rule);
    };
  }
  const exact = agreements("exact");
  const simplified = agreements("simplified");
  const words = a.sung.map((l) => l.text);
  const passages: Passage[] = [];
  if (words.length !== b.sung.length) throw new Error("Different line counts");
  for (const index of a.gaps.keys()) {
    for (const sung of [false, true]) {
      const original = (sung ? a.sung : a.gaps)[index];
      const imported = (sung ? b.sung : b.gaps)[index];
      if (!original || !imported) continue;
      if (original.text !== imported.text) throw new Error("Different lyrics");
      if (exact(sung, index)) continue;
      passages.push({
        index,
        sung,
        original,
        imported,
        detailOnly: simplified(sung, index),
        cue: sung ? cues[index] : gapCue(cues, index, words.length),
      });
    }
  }
  return { words, cues, passages };
}

export function comparisons(root: string, date: string) {
  const run = saved(root, date);
  const directory = join(root, "audio", "comparisons", date);
  return run.readings.flatMap(({ ref, job, variant }) => {
    if (variant !== "complete" || !("answer" in job)) return [];
    const { mp3 } = song(root, ref.id);
    const file = join(directory, `${ref.id}.json`);
    const { content } = readRecording(job.answer, run.threshold);
    const comparison = compare(ref.sheet, content, job.cues, ref.unsure);
    return [
      {
        mp3,
        comparison,
        load() {
          return existsSync(file)
            ? checkReference(read(file) as Reference, ref.id)
            : { ...ref, reviewed: false };
        },
        save(next: Reference) {
          checkReference(next, ref.id);
          if (next.set !== ref.set)
            throw new Error("Cannot change recording set");
          mkdirSync(directory, { recursive: true });
          write(file, next);
        },
      },
    ];
  });
}
