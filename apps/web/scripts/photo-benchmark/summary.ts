// The summary of a run, as Markdown for docs/photo-benchmark.md. It names
// songs only by sheet id, and holds no titles or lyrics, since the songs are
// under copyright. See openspec/specs/photo-benchmark.
import { isFailed, type Reading, type SetupFile, type SongResult } from "./run";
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

interface SongSummary {
  id: string;
  readings: Reading[];
  failed: number;
  score: number;
}

export function summarize(
  folder: string,
  setup: SetupFile,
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
  const settings = Object.entries(setup.settings)
    .map(([name, value]) => `, ${name} ${value}`)
    .join("");

  const lines = [
    `### ${setup.setup} on ${setup.variant} (${folder})`,
    "",
    `Model ${setup.model}${settings}. ${String(setup.runsPerSong)} readings per song, photos at ${String(setup.longEdge)} px. Prompt sha256 ${setup.promptHash.slice(0, 12)}.`,
    "",
  ];
  if (scored.length > 0) {
    const worst = scored.reduce((a, b) => (b.score < a.score ? b : a));
    lines.push(
      `**Mean score ${one(mean(scored.map((song) => song.score)))}**, worst song \`${worst.id}\` at ${one(worst.score)}. $${mean(all.map((r) => r.dollars)).toFixed(2)} and ${mean(all.map((r) => r.seconds)).toFixed(0)} s per reading on average.`,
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
  const others = new Map<string, number>();
  for (const reading of all) {
    if (reading.model !== setup.model) {
      others.set(reading.model, (others.get(reading.model) ?? 0) + 1);
    }
  }
  for (const [model, count] of others) {
    lines.push(`${String(count)} readings were answered by ${model}.`, "");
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
      `| \`${song.id}\` | ${one(song.score)} | ${one(Math.min(...scores))}–${one(Math.max(...scores))} | ${lost.join(" | ")} | $${mean(song.readings.map((r) => r.dollars)).toFixed(2)} | ${mean(song.readings.map((r) => r.seconds)).toFixed(0)} s |`,
    );
  }
  return `${lines.join("\n")}\n`;
}
