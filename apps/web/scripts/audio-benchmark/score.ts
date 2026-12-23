import { readChord } from "chordsheet";
import { readRecording } from "../../app/audio/answer.server";
import {
  linesOf,
  type Reference,
  type Variant,
} from "../../harness/audio-model";
import { edits, match, type Pair } from "./align";
import { symbol, type Rule } from "./chords";
import type { Job } from "./modal";

export function ratio(n: number, d: number) {
  return d === 0 ? null : n / d;
}

// Combined precision and recall count exact hits by location, even when
// the best name-only sequence alignment pairs repeated chords differently.
export function placement(pairs: Pair[]) {
  let recognized = 0,
    exact = 0,
    near = 0,
    referenceSung = 0,
    importedSung = 0,
    hits = 0,
    crossed = 0;
  const spots = new Map<string, number>();
  for (const { want, got } of pairs) {
    if (want?.sung) referenceSung++;
    if (got?.sung) importedSung++;
    if (want && got && want.sung !== got.sung) crossed++;
    if (want?.sung && want.name === got?.name) {
      recognized++;
      // A change that landed in a break has no syllable to compare.
      if (got.sung) {
        if (want.line === got.line && want.at === got.at) exact++;
        if (Math.abs(want.syllable - got.syllable) <= 1) near++;
      }
    }
    for (const change of [want, got]) {
      if (!change?.sung) continue;
      const key = [change.line, change.at, change.name].join("/");
      const delta = change === want ? 1 : -1;
      const count = spots.get(key) ?? 0;
      if (count * delta < 0) hits++;
      spots.set(key, count + delta);
    }
  }
  return {
    recognized,
    exact,
    near,
    referenceSung,
    importedSung,
    hits,
    crossed,
  };
}

export function placementRates(c: ReturnType<typeof placement>) {
  return {
    exactPlacement: ratio(c.exact, c.recognized),
    withinOne: ratio(c.near, c.recognized),
    precision: ratio(c.hits, c.importedSung),
    recall: ratio(c.hits, c.referenceSung),
    f1: ratio(2 * c.hits, c.referenceSung + c.importedSung),
  };
}

export interface Prediction {
  likelihood: number;
  marked: boolean;
  error: boolean | null;
  alternative: boolean;
}

export function score(
  ref: Reference,
  variant: Variant,
  job: Extract<Job, { answer: unknown }>,
  rule: Rule,
  threshold: number,
  retainedOnly = false,
) {
  const { answer, syllables } = job;
  const { content } = readRecording(answer, threshold);
  const { pairs, skipped, repeated } = match(
    ref,
    content,
    rule,
    variant,
    syllables,
    retainedOnly,
  );
  const chords = linesOf(content).flatMap((l) => l.chords);
  const predictions: Prediction[] = answer.guesses.map(([chosen], index) => ({
    likelihood: chosen[1],
    marked: chords[index]?.alternatives !== undefined,
    error: null,
    alternative: false,
  }));
  for (const { want, got } of pairs) {
    if (!got) continue;
    const prediction = predictions[got.index];
    const guesses = answer.guesses[got.index];
    if (!prediction || !guesses) throw new Error("Missing guess");
    prediction.error = got.name !== want?.name;
    if (want && prediction.error) {
      prediction.alternative = guesses.slice(1).some(([name]) => {
        const other = readChord(name);
        return other !== null && symbol(other, rule) === want.name;
      });
    }
  }
  const sung = edits(pairs.filter((p) => (p.want ?? p.got)?.sung));
  const instrumental = edits(pairs.filter((p) => !(p.want ?? p.got)?.sung));
  return {
    counts: {
      ...edits(pairs),
      rightSung: sung.right,
      wrongSung: sung.wrong,
      missingSung: sung.missing,
      extraSung: sung.extra,
      rightInstrumental: instrumental.right,
      wrongInstrumental: instrumental.wrong,
      missingInstrumental: instrumental.missing,
      extraInstrumental: instrumental.extra,
      ...placement(pairs),
      skippedReference: skipped.want,
      skippedImported: skipped.got,
      repeatedReference: repeated.want,
      repeatedImported: repeated.got,
    },
    predictions,
  };
}
export type Score = ReturnType<typeof score>;

export function highlights(predictions: Prediction[], wrong: number) {
  const judged = predictions.filter((p) => p.error !== null);
  const errors = judged.filter((p) => p.error);
  const marked = judged.filter((p) => p.marked).length;
  const caught = errors.filter((p) => p.marked).length;
  const alternatives = errors.filter((p) => p.alternative);
  const highlighted = predictions.filter((p) => p.marked).length;
  return {
    highlighted,
    caught,
    effort: ratio(highlighted, predictions.length),
    errorRecall: ratio(caught, errors.length),
    errorAmongMarked: ratio(caught, marked),
    errorAmongUnmarked: ratio(errors.length - caught, judged.length - marked),
    available: ratio(alternatives.length, wrong),
    offered: ratio(alternatives.filter((p) => p.marked).length, wrong),
  };
}

export function budgets(predictions: Prediction[]) {
  const ordered = predictions
    .slice()
    .sort((a, b) => a.likelihood - b.likelihood);
  const errors = ordered.filter((p) => p.error).length;
  return [10, 15, 20, 25, 30].map((budget) => {
    const limit = Math.floor((ordered.length * budget) / 100);
    const threshold = ordered[limit]?.likelihood ?? 1;
    const marked = ordered.filter((p) => p.likelihood < threshold);
    const caught = marked.filter((p) => p.error).length;
    return {
      budget,
      threshold,
      marked: marked.length,
      effort: ratio(marked.length, ordered.length),
      caught,
      recall: ratio(caught, errors),
    };
  });
}
