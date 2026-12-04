import { readPhotoAnswer } from "chordsheet";
import { describe, expect, it } from "vitest";

import { KINDS, mistakes, scoreAnswer, total } from "./score";

// Sheets written in the photo answer format, read as the app reads answers.
// The lines are from "Amazing Grace", which is in the public domain.
function sheet(text: string) {
  return readPhotoAnswer(text);
}

// What the answer's mistakes cost, leaving out kinds that cost nothing.
function costs(expected: string, answer: string) {
  const cost = mistakes(sheet(expected), sheet(answer));
  return Object.fromEntries(
    Object.entries(cost).filter(([, value]) => value !== 0),
  );
}

const SONG = `{title: Amazing Grace}
{start_of_verse: Verse 1}
A[D]mazing [G]grace, how [D]sweet the sound
That saved a [A]wretch like [D]me
{end_of_verse}
{start_of_verse: Verse 2}
'Twas [D]grace that taught my [G]heart to [D]fear
And grace my fears re[A]lieved
{end_of_verse}`;

describe("score", () => {
  it("gives 100 for a perfect answer", () => {
    const score = scoreAnswer(sheet(SONG), sheet(SONG));
    expect(score.score).toBe(100);
    expect(total(score.cost)).toBe(0);
  });

  it("gives 0 for an empty answer", () => {
    expect(scoreAnswer(sheet(SONG), sheet("")).score).toBe(0);
  });

  it("gives 0 for an answer worse than nothing", () => {
    const junk = Array.from({ length: 200 }, () => "[E]la").join(" ");
    expect(scoreAnswer(sheet(SONG), sheet(junk)).score).toBe(0);
  });

  it("costs an empty answer every part of the sheet", () => {
    const expected = sheet(`{title: Amazing Grace}
{start_of_verse: Verse 1}
A[D]mazing [G]grace
how sweet
{end_of_verse}
{start_of_verse: Verse 2}
the sound
{end_of_verse}`);
    // 6 words, 2 chords at 2, a section break, 2 line breaks at 0.25, two
    // labels at 0.25 and the title.
    expect(scoreAnswer(expected, sheet("")).empty).toBe(
      6 + 4 + 1 + 0.5 + 0.5 + 1,
    );
  });

  it("gives the points lost by kind", () => {
    const answer = SONG.replace("A[D]mazing", "Ama[D]zing");
    const score = scoreAnswer(sheet(SONG), sheet(answer));
    expect(score.lost.chordPlaces).toBeCloseTo(100 - score.score);
    for (const kind of KINDS) {
      if (kind !== "chordPlaces") expect(score.lost[kind]).toBe(0);
    }
  });
});

describe("words", () => {
  it("costs a misread word 1", () => {
    expect(
      costs("Amazing grace, how sweet", "Amazing grace, how sweat"),
    ).toEqual({ words: 1 });
  });

  it("costs a missing and an extra word 1 each", () => {
    expect(costs("Amazing grace, how sweet", "Amazing grace, sweet")).toEqual({
      words: 1,
    });
    expect(
      costs("Amazing grace, how sweet", "Amazing grace, oh how sweet"),
    ).toEqual({ words: 1 });
  });

  it("costs only the punctuation 0.25", () => {
    expect(
      costs("Amazing grace, how sweet", "Amazing grace how sweet"),
    ).toEqual({ punctuation: 0.25 });
  });

  it("costs only the case 0.25", () => {
    expect(
      costs("Amazing grace, how sweet", "amazing grace, how sweet"),
    ).toEqual({ punctuation: 0.25 });
  });

  it("matches words across other line breaks", () => {
    expect(
      costs(
        "Amazing grace, how sweet\nthe sound",
        "Amazing grace,\nhow sweet the sound",
      ),
    ).toEqual({ lineBreaks: 0.5 });
  });
});

describe("chords", () => {
  it("costs a wrong chord 2", () => {
    expect(costs("A[D]mazing [G]grace", "A[D]mazing [Em]grace")).toEqual({
      chordNames: 2,
    });
  });

  it("costs a chord one syllable late 1", () => {
    expect(costs("A[D]mazing [G]grace", "Ama[D]zing [G]grace")).toEqual({
      chordPlaces: 1,
    });
  });

  it("costs a missing and an extra chord 2 each", () => {
    expect(costs("A[D]mazing [G]grace", "A[D]mazing grace")).toEqual({
      chordNames: 2,
    });
    expect(costs("A[D]mazing [G]grace", "A[D]mazing [G]grace[D]")).toEqual({
      chordNames: 2,
    });
  });

  it("matches two spellings of the same chord", () => {
    expect(costs("A[Bb]mazing grace", "A[A#]mazing grace")).toEqual({
      chordNames: 2,
    });
    expect(costs("A[Bb]mazing grace", "A[B♭]mazing grace")).toEqual({});
  });

  it("doesn't count a chord in another line as moved", () => {
    expect(
      costs(
        "A[D]mazing [G]grace\nhow sweet the sound",
        "A[D]mazing grace\nhow [G]sweet the sound",
      ),
    ).toEqual({ chordNames: 4 });
  });

  it("keeps a chord on a misread word in place", () => {
    expect(costs("A[D]mazing [G]grace", "A[D]mazinc [G]grace")).toEqual({
      words: 1,
    });
  });

  it("compares lines with only chords", () => {
    expect(
      costs("[D] [G] [D]\nAmazing grace", "[D] [G] [D]\nAmazing grace"),
    ).toEqual({});
    expect(
      costs("[D] [G] [D]\nAmazing grace", "[D] [A] [D]\nAmazing grace"),
    ).toEqual({ chordNames: 2 });
  });
});

describe("structure", () => {
  it("costs two sections as one 1", () => {
    expect(
      costs(
        "{start_of_verse}\nAmazing grace\n{end_of_verse}\n{start_of_verse}\nhow sweet the sound\n{end_of_verse}",
        "{start_of_verse}\nAmazing grace\nhow sweet the sound\n{end_of_verse}",
      ),
    ).toEqual({ sections: 1 });
  });

  it("costs a line break in another place 0.25 each", () => {
    expect(
      costs(
        "Amazing grace\nhow sweet the sound",
        "Amazing grace how sweet\nthe sound",
      ),
    ).toEqual({ lineBreaks: 0.5 });
  });

  it("costs a different label 0.25", () => {
    expect(
      costs(
        "{start_of_verse: Verse 1}\nAmazing grace\n{end_of_verse}",
        "{start_of_verse: Strophe 1}\nAmazing grace\n{end_of_verse}",
      ),
    ).toEqual({ labels: 0.25 });
  });

  it("costs a different title 1", () => {
    expect(
      costs(
        "{title: Amazing Grace}\nAmazing grace",
        "{title: Amazing}\nAmazing grace",
      ),
    ).toEqual({ title: 1 });
  });
});
