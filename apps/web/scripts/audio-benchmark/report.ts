import { isSheetId } from "../photo-test-set/test-set";
import { readRecording } from "../../app/audio/answer.server";
import { linesOf } from "../../harness/audio-model";
import { type Rule } from "./chords";
import { recover } from "./repeats";
import type { Run, Reading } from "./run";
import {
  budgets,
  highlights,
  placementRates,
  ratio,
  score,
  type Score,
} from "./score";

// Bump when the same saved answers can earn different scores.
// Version 2 stops sung matches from crossing a reviewed instrumental.
// Version 3 counts a held chord once within a section on each side.
// Version 4 counts a held chord once across breaks and sections, and matches
// changes that land just across a break.
export const scoringVersion = 4;

function pool(scores: Score[]) {
  const first = scores[0];
  if (!first) return null;
  const counts = { ...first.counts };
  for (const { counts: next } of scores.slice(1)) {
    for (const field of Object.keys(counts) as (keyof typeof counts)[]) {
      counts[field] += next[field];
    }
  }
  const predictions = scores.flatMap((s) => s.predictions);
  const { right, wrong, missing, extra } = counts;
  return {
    ...counts,
    editsPer100: ratio(
      100 * (wrong + missing + extra),
      right + wrong + missing,
    ),
    ...placementRates(counts),
    ...highlights(predictions, wrong),
  };
}

type Metrics = ReturnType<typeof pool>;
function difference(now: Metrics, before: Metrics) {
  if (!now || !before) return null;
  const changes: Record<string, number | null> = {};
  for (const field of Object.keys(now) as (keyof typeof now)[]) {
    const a = now[field],
      b = before[field];
    changes[field] = a === null || b === null ? null : a - b;
  }
  return changes;
}

function measure(r: Reading, rule: Rule, threshold: number, retained = false) {
  if ("error" in r.job) return null;
  try {
    return score(r.ref, r.variant, r.job, rule, threshold, retained);
  } catch {
    // A malformed answer or a line mismatch is a failed reading. Never
    // include a parser error in the public report: it may contain lyrics.
    return null;
  }
}

function byRule(
  run: Run,
  group: Reading[],
  previous: Map<Reading, { run: Run; reading: Reading }>,
  rule: Rule,
) {
  const current: Score[] = [],
    prior: Score[] = [],
    short: Score[] = [],
    full: Score[] = [];
  const songs = group.map((r) => {
    const sheetId = r.ref.id;
    if (!isSheetId(sheetId)) throw new Error("Invalid sheet ID");
    const reading = measure(r, rule, run.threshold);
    const cost = { seconds: r.job.seconds, elapsed: r.elapsed, usd: r.cost };
    if (!reading)
      return {
        sheetId,
        ...cost,
        metrics: null,
        delta: null,
        repeatDelta: null,
      };
    current.push(reading);
    const old = previous.get(r);
    const baseline = old && measure(old.reading, rule, old.run.threshold);
    if (baseline) prior.push(baseline);
    const metrics = pool([reading]);
    const delta = baseline ? difference(metrics, pool([baseline])) : null;
    let repeatDelta = null;
    if (r.variant === "missing") {
      const other = run.readings.find(
        (o) =>
          o.variant === "complete" &&
          o.version === r.version &&
          o.ref.id === sheetId,
      );
      const complete = other && measure(other, rule, run.threshold, true);
      const shorter = measure(r, rule, run.threshold, true);
      if (complete && shorter) {
        short.push(shorter);
        full.push(complete);
        repeatDelta = repeatDifference([shorter], [complete]);
      }
    }
    return { sheetId, ...cost, metrics, delta, repeatDelta };
  });
  const overall = pool(current);
  return {
    rule,
    songs,
    overall,
    delta:
      prior.length === current.length ? difference(overall, pool(prior)) : null,
    repeatDelta: repeatDifference(short, full),
    budgets: budgets(current.flatMap((s) => s.predictions)),
    failures: songs.length - current.length,
    elapsed: songs.reduce((sum, s) => sum + s.elapsed, 0),
    seconds: songs.some((s) => s.seconds === null)
      ? null
      : songs.reduce((sum, s) => sum + (s.seconds ?? 0), 0),
    usd: songs.some((s) => s.usd === null)
      ? null
      : songs.reduce((sum, s) => sum + (s.usd ?? 0), 0),
  };
}

function repeatDifference(short: Score[], full: Score[]) {
  const d = difference(pool(short), pool(full));
  if (!d) return null;
  const { editsPer100, exactPlacement, withinOne, precision, recall, f1 } = d;
  return {
    songs: short.length,
    editsPer100,
    exactPlacement,
    withinOne,
    precision,
    recall,
    f1,
  };
}

// Lines the lyrics left out, whether the import brought them back or not.
function restored(r: Reading) {
  if ("error" in r.job) return null;
  try {
    const { content } = readRecording(r.job.answer, 0);
    const sung = linesOf(content).filter((l) => l.text.trim());
    const { counts, extra } = recover(
      r.ref,
      r.variant,
      sung,
      r.job.added ?? [],
    );
    const { exact, varied } = counts;
    return {
      restored: exact.recovered + varied.recovered,
      missing: exact.missing + varied.missing,
      extra,
    };
  } catch {
    return null; // The error may contain lyrics.
  }
}

function repeatedLines(group: Reading[]) {
  const songs = group.map((r) => ({ sheetId: r.ref.id, lines: restored(r) }));
  const overall = { restored: 0, missing: 0, extra: 0 };
  for (const { lines } of songs)
    for (const field of ["restored", "missing", "extra"] as const)
      overall[field] += lines?.[field] ?? 0;
  return { songs, overall };
}

export function report(run: Run, history: Iterable<Run> = []) {
  const previous = new Map<Reading, { run: Run; reading: Reading }>();
  for (const old of history) {
    for (const r of run.readings) {
      if (previous.has(r)) continue;
      const reading = old.readings.find(
        (o) =>
          o.ref.id === r.ref.id &&
          o.version === r.version &&
          o.variant === r.variant &&
          o.ref.set === r.ref.set &&
          !("error" in o.job),
      );
      if (reading) previous.set(r, { run: old, reading });
    }
    if (previous.size === run.readings.length) break;
  }
  const groups = [];
  for (const set of ["tuning", "test"] as const) {
    for (const variant of ["complete", "missing"] as const) {
      const group = run.readings.filter(
        (r) => r.ref.set === set && r.variant === variant,
      );
      if (group.length) {
        groups.push({
          set,
          variant,
          threshold: run.threshold,
          repeats: repeatedLines(group),
          simplified: byRule(run, group, previous, "simplified"),
          exact: byRule(run, group, previous, "exact"),
        });
      }
    }
  }
  return groups;
}
