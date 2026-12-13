// Spike: read each answer with the app's photo answer reader, check it, and score it
// against the expected sheet moved to the recording's key. Throwaway.
// usage: node run-ts.mjs check-answers.ts main <work dir> <answer name, e.g. answer-de>
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import {
  checkSheet,
  guessKey,
  keyAbove,
  pitchOf,
  plainLines,
  readPhotoAnswer,
  sheetChords,
  songKey,
  transposeSheet,
  writeMarkedChord,
  type ChordSheet,
} from "../../packages/chordsheet/src/index.ts";
import { mistakes } from "../../apps/web/scripts/photo-benchmark/score.ts";

export function main(S: string, NAME: string) {
  const shifts: Record<string, number> = JSON.parse(
    readFileSync(`${S}/results/shifts.json`, "utf8"),
  );

  // Major or minor triad only, so A7 and A count as the same chord.
  function triads(sheet: ChordSheet): ChordSheet {
    return {
      ...sheet,
      sections: sheet.sections.map((s) => ({
        ...s,
        lines: s.lines.map((l) => ({
          ...l,
          chords: l.chords.map(({ suffix, mark, bass, ...rest }) => {
            const minor = !!suffix && /^m(?!aj)/.test(suffix);
            return minor ? { ...rest, suffix: "m" } : rest;
          }),
        })),
      })),
    };
  }

  // Every root and bass spelled with sharps, so D# and Eb count as the same chord.
  const SHARPS = [
    "C",
    "C#",
    "D",
    "D#",
    "E",
    "F",
    "F#",
    "G",
    "G#",
    "A",
    "A#",
    "B",
  ];
  function byPitch(sheet: ChordSheet): ChordSheet {
    return {
      ...sheet,
      sections: sheet.sections.map((s) => ({
        ...s,
        lines: s.lines.map((l) => ({
          ...l,
          chords: l.chords.map((c) => ({
            ...c,
            root: SHARPS[pitchOf(c.root)]!,
            ...(c.bass ? { bass: SHARPS[pitchOf(c.bass)]! } : {}),
          })),
        })),
      })),
    };
  }

  // Chords above the lyrics, for reading.
  function render(sheet: ChordSheet): string {
    const out: string[] = [];
    for (const s of sheet.sections) {
      out.push(`[${s.label ?? ""}]`);
      for (const l of s.lines) {
        let top = "";
        for (const c of l.chords) {
          const name = writeMarkedChord(c);
          const at = Math.max(c.at, top.length ? top.length + 1 : 0);
          top = top.padEnd(at) + name;
        }
        if (top) out.push(top);
        if (l.text.trim()) out.push(l.text);
      }
      out.push("");
    }
    return out.join("\n");
  }

  const rows: string[] = [];
  for (const slug of readdirSync(`${S}/results`).sort()) {
    const file = `${S}/results/${slug}/${NAME}.txt`;
    if (!existsSync(file)) continue;
    const answer = readPhotoAnswer(readFileSync(file, "utf8"));
    const problems = checkSheet(answer.content);
    const lyrics = readFileSync(`${S}/lyrics/${slug}.txt`, "utf8")
      .split("\n")
      .filter((l) => l.trim() && !(l.startsWith("[") && l.endsWith("]")));
    // A repeat count such as "x2" after a line of chords counts as a lyric line in plainLines; leave it out here.
    const sameLines =
      JSON.stringify(
        plainLines(answer.content).filter((l) => !/^\s*x\d+\s*$/.test(l)),
      ) === JSON.stringify(lyrics);

    const raw = JSON.parse(
      readFileSync(`${S}/dataset/songs/${slug}/expected.json`, "utf8"),
    );
    const content: ChordSheet =
      typeof raw.content === "string" ? JSON.parse(raw.content) : raw.content;
    const from = songKey(content) ?? guessKey(sheetChords(content))!;
    const expected = transposeSheet(
      content,
      from,
      keyAbove(from, shifts[slug] ?? 0),
    );
    writeFileSync(`${S}/results/${slug}/expected-moved.txt`, render(expected));
    writeFileSync(
      `${S}/results/${slug}/${NAME}-sheet.txt`,
      render(answer.content),
    );
    writeFileSync(
      `${S}/results/${slug}/${NAME}-sheet.json`,
      JSON.stringify(answer.content),
    );
    writeFileSync(
      `${S}/results/${slug}/expected-moved.json`,
      JSON.stringify(expected),
    );

    const want = sheetChords(expected).length;
    // The same answer without its lines of chords only: the sheets have none.
    const sung: ChordSheet = {
      ...answer.content,
      sections: answer.content.sections
        .map((sec) => ({
          ...sec,
          lines: sec.lines.filter((l) => l.text.trim() !== ""),
        }))
        .filter((sec) => sec.lines.length > 0),
    };
    const sungLoose = mistakes(
      { content: triads(byPitch(expected)) },
      { content: triads(byPitch(sung)) },
    );
    const exact = mistakes(
      { content: byPitch(expected) },
      { content: byPitch(answer.content) },
    );
    const loose = mistakes(
      { content: triads(byPitch(expected)) },
      { content: triads(byPitch(answer.content)) },
    );
    rows.push(
      `${slug.padEnd(36)} valid ${problems.length === 0 ? "yes" : "NO " + problems.length}  same lines ${sameLines ? "yes" : "NO"}` +
        `  sheet chords ${String(want).padStart(3)}  got ${String(sheetChords(answer.content).length).padStart(3)}` +
        `  wrong/missing/extra: same chord ${String(exact.chordNames / 2).padStart(3)} triads ${String(loose.chordNames / 2).padStart(3)}` +
        `  other syllable: ${String(loose.chordPlaces).padStart(3)}` +
        `  | sung lines only: got ${String(sheetChords(sung).length).padStart(3)} triads wrong ${String(sungLoose.chordNames / 2).padStart(3)} other syllable ${String(sungLoose.chordPlaces).padStart(3)}`,
    );
  }
  console.log(rows.join("\n"));
}
