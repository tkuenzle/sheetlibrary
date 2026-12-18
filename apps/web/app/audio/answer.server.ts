import {
  ARTIST_MAX,
  checkSheet,
  type Key,
  type PhotoAnswer,
  readChord,
  readPhotoAnswer,
  TITLE_MAX,
  writeChord,
} from "chordsheet";

type Candidate = [string, number];

export interface RecordingAnswer {
  text: string;
  key: Key;
  title?: string;
  artist?: string;
  escapes: Record<string, string>;
  guesses: [Candidate, Candidate, Candidate][];
}

function tag(value: string | undefined, max: number) {
  return value
    ?.normalize("NFC")
    .trim()
    .slice(0, max)
    .replace(/[\ud800-\udbff]$/, "")
    .trimEnd();
}

export function readRecording(
  result: RecordingAnswer,
  threshold: number,
): PhotoAnswer {
  const { content } = readPhotoAnswer(result.text);
  if (
    !content.sections.length ||
    !Object.hasOwn(result, "key") ||
    !(threshold >= 0 && threshold <= 1)
  ) {
    throw new Error("Invalid recording answer");
  }
  content.key = result.key;
  let index = 0;
  for (const section of content.sections) {
    for (const line of section.lines) {
      // The writer substitutes individual private-use characters, keeping
      // UTF-16 chord positions intact even around literal [C] and {title: …}.
      line.text = line.text.replace(
        /[\ue000-\uf8ff]/g,
        (c) => result.escapes[c] ?? c,
      );
      for (const chord of line.chords) {
        const choices = result.guesses[index++];
        if (choices?.length !== 3 || choices[0][0] !== writeChord(chord)) {
          throw new Error("Chords out of order");
        }
        const likelihood = choices[0][1];
        const alternatives = choices.slice(1).map(([symbol, likelihood]) => {
          const parsed = readChord(symbol);
          if (!parsed) throw new Error("Invalid alternative");
          return { ...parsed, likelihood };
        });
        if (
          choices.some(
            ([, score]) => !Number.isFinite(score) || score < 0 || score > 1,
          )
        ) {
          throw new Error("Invalid chord likelihood");
        }
        if (likelihood < threshold)
          Object.assign(chord, { likelihood, alternatives });
      }
    }
  }
  if (index !== result.guesses.length || checkSheet(content).length) {
    throw new Error("Invalid recording sheet");
  }
  const title = tag(result.title, TITLE_MAX);
  const artist = tag(result.artist, ARTIST_MAX);
  return { content, ...(title && { title }), ...(artist && { artist }) };
}
