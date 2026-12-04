// The summary of a run, as Markdown for docs/photo-benchmark.md. It names
// songs only by sheet id, and holds no titles or lyrics, since the songs are
// under copyright. See openspec/specs/photo-benchmark.
import { isFailed, type Reading, type RunFile, type SongResult } from "./run";
import { KINDS, type Kind } from "./score";

const KIND_NAMES: Record<Kind, string> = {
  words: "Words",
  punctuation: "Punct.",
  chordNames: "Chord names",
  chordPlaces: "Chord places",
  sections: "Sections",
  lineBreaks: "Line breaks",
  labels: "Labels",
  title: "Title",
};

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

const one = (value: number) => value.toFixed(1);

// The mean cost of the readings with a known cost, or "unknown".
function cost(readings: Reading[]): string {
  const known = readings.flatMap((r) =>
    r.dollars === null ? [] : [r.dollars],
  );
  return known.length === 0 ? "unknown" : `$${mean(known).toFixed(2)}`;
}

interface SongSummary {
  id: string;
  readings: Reading[];
  failed: number;
  score: number;
}

export function summarize(
  folder: string,
  run: RunFile,
  results: SongResult[],
): string {
  const songs: SongSummary[] = results.map((result) => {
    const readings = result.readings.filter(
      (reading): reading is Reading => !isFailed(reading),
    );
    return {
      id: result.id,
      readings,
      failed: result.readings.length - readings.length,
      score: readings.length === 0 ? 0 : mean(readings.map((r) => r.score)),
    };
  });
  const scored = songs.filter((song) => song.readings.length > 0);
  const all = scored.flatMap((song) => song.readings);
  const models = new Map<string, number>();
  for (const reading of all) {
    models.set(reading.model, (models.get(reading.model) ?? 0) + 1);
  }
  const answeredBy = [...models]
    .map(([model, count]) => `${model} (${String(count)})`)
    .join(", ");

  const lines = [
    `### ${run.deployment} on ${run.variant} (${folder})`,
    "",
    `${run.url}. ${String(run.runsPerSong)} readings per song, photos at ${String(run.longEdge)} px.${answeredBy ? ` Answered by ${answeredBy}.` : ""}`,
    "",
  ];
  if (scored.length > 0) {
    const worst = scored.reduce((a, b) => (b.score < a.score ? b : a));
    lines.push(
      `**Mean score ${one(mean(scored.map((song) => song.score)))}**, worst song \`${worst.id}\` at ${one(worst.score)}. ${cost(all)} and ${mean(all.map((r) => r.seconds)).toFixed(0)} s per reading on average.`,
      "",
    );
  }
  const failed = songs.reduce((sum, song) => sum + song.failed, 0);
  if (failed > 0) {
    const which = songs
      .filter((song) => song.failed > 0)
      .map((song) => `\`${song.id}\` ${String(song.failed)}`)
      .join(", ");
    lines.push(
      `${String(failed)} readings failed and are left out: ${which}.`,
      "",
    );
  }
  const unknown = all.filter((reading) => reading.dollars === null).length;
  if (unknown > 0) {
    lines.push(
      `${String(unknown)} readings have no known cost and are left out of the costs.`,
      "",
    );
  }

  lines.push(
    "Points lost by kind are means over the readings.",
    "",
    `| Sheet | Score | Range | ${KINDS.map((kind) => KIND_NAMES[kind]).join(" | ")} | Cost | Time |`,
    `| --- | --- | --- | ${KINDS.map(() => "---").join(" | ")} | --- | --- |`,
  );
  for (const song of songs) {
    if (song.readings.length === 0) {
      lines.push(
        `| \`${song.id}\` | failed | | ${KINDS.map(() => "").join(" | ")} | | |`,
      );
      continue;
    }
    const scores = song.readings.map((r) => r.score);
    const lost = KINDS.map((kind) =>
      one(mean(song.readings.map((r) => r.lost[kind]))),
    );
    lines.push(
      `| \`${song.id}\` | ${one(song.score)} | ${one(Math.min(...scores))}–${one(Math.max(...scores))} | ${lost.join(" | ")} | ${cost(song.readings)} | ${mean(song.readings.map((r) => r.seconds)).toFixed(0)} s |`,
    );
  }
  return `${lines.join("\n")}\n`;
}
