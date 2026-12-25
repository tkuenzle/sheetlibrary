import { readRecording } from "../../app/audio/answer.server";
import type { Job } from "./modal";

// The import adds repeats the lyrics leave out. Take those lines out again,
// with their guesses, to compare the supplied lines. Older jobs added none.
export function suppliedLines(
  job: Extract<Job, { answer: unknown }>,
  threshold: number,
) {
  const { content } = readRecording(job.answer, threshold);
  const added = new Set(job.added);
  if (!added.size) return { content, guesses: job.answer.guesses };
  const guesses: typeof job.answer.guesses = [];
  let sung = 0,
    chord = 0;
  for (const section of content.sections) {
    section.lines = section.lines.filter((line) => {
      const first = chord;
      chord += line.chords.length;
      if (line.text.trim() && added.has(sung++)) return false;
      guesses.push(...job.answer.guesses.slice(first, chord));
      return true;
    });
  }
  content.sections = content.sections.filter((s) => s.lines.length);
  return { content, guesses };
}
