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
import { symbol, type Rule } from "./chords";
import { read, song, write } from "./dataset";
import { saved } from "./run";

// Group instrumental rows by the sung lines on either side. An empty gap
// still matters when just one sheet includes an intro, break or outro.
function split(sheet: ChordSheet) {
  const sung: Line[] = [];
  const gaps: Line[] = [{ text: "", chords: [] }];
  for (const { text, chords } of linesOf(sheet)) {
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
): Comparison {
  const a = split(sheet);
  const b = split(content);
  const words = a.sung.map((l) => l.text);
  const passages: Passage[] = [];
  if (words.length !== b.sung.length) throw new Error("Different line counts");
  for (const index of a.gaps.keys()) {
    for (const sung of [false, true]) {
      const original = (sung ? a.sung : a.gaps)[index];
      const imported = (sung ? b.sung : b.gaps)[index];
      if (!original || !imported) continue;
      if (original.text !== imported.text) throw new Error("Different lyrics");
      if (same(original, imported, "exact")) continue;
      passages.push({
        index,
        sung,
        original,
        imported,
        detailOnly: same(original, imported, "simplified"),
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
    const comparison = compare(ref.sheet, content, job.cues);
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
