import {
  type GuessedChord,
  keepChord,
  pickAlternative,
  readChord,
  readMarkedChord,
  writeMarkedChord,
} from "chordsheet";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { alsoLikely, ChordInput } from "./chord-input";

function nothing() {
  return undefined;
}

// A chord, such as "(G)", with its likelihood and its alternatives.
function guessed(
  text: string,
  likelihood: number,
  ...alternatives: [string, number][]
): GuessedChord {
  return {
    ...chord(text),
    likelihood,
    alternatives: alternatives.map(([other, likely]) => ({
      ...chord(other),
      likelihood: likely,
    })),
  };
}

function chord(text: string) {
  const read = readMarkedChord(text);
  if (!read) throw new Error(`Not a chord: ${text}`);
  return read;
}

// The chord input, open on `editing`, as it shows when it opens or after
// a pick: the field holds the chord.
function render(
  editing: GuessedChord | null,
  initial = editing ? writeMarkedChord(editing) : "",
) {
  return renderToString(
    <ChordInput
      inputRef={{ current: null }}
      formRef={{ current: null }}
      left={0}
      top={0}
      docked={false}
      closing={false}
      initial={initial}
      editing={editing}
      sheetChords={[readChord("G"), readChord("D")].filter((c) => c !== null)}
      sheetKey={null}
      letterBox={() => null}
      onCommit={nothing}
      onTry={nothing}
      onKeep={nothing}
      onRemove={nothing}
      onCancel={nothing}
    />,
  );
}

// The names of the options in the group, in order.
function group(html: string, name: string) {
  const start = html.indexOf(`role="group" aria-label="${name}"`);
  if (start < 0) return null;
  const end = html.indexOf("</ul>", start);
  return [
    ...html.slice(start, end).matchAll(/<li[^>]*aria-label="([^"]*)"/g),
  ].map((match) => match[1]);
}

// What the options in the group show, such as "C 31%".
function shown(html: string, name: string) {
  const start = html.indexOf(`role="group" aria-label="${name}"`);
  const end = html.indexOf("</ul>", start);
  return [...html.slice(start, end).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(
    (match) => match[1]?.replace(/<small>(.*?)<\/small>/, " $1"),
  );
}

const g = guessed("G", 0.52, ["Em", 0.12], ["C", 0.31]);

describe("alsoLikely", () => {
  it("lists the alternatives, the most likely first, with their index", () => {
    expect(
      alsoLikely(g).map(({ root, suffix, index }) => [root, suffix, index]),
    ).toEqual([
      ["C", undefined, 1],
      ["E", "m", 0],
    ]);
  });

  it("is empty for a chord without alternatives, or no chord", () => {
    expect(alsoLikely(chord("G"))).toEqual([]);
    expect(alsoLikely(null)).toEqual([]);
  });
});

describe("ChordInput", () => {
  it("shows the alternatives of a highlighted chord, the most likely first", () => {
    const html = render(g);
    expect(html).toContain("Also likely here");
    expect(shown(html, "Also likely here")).toEqual(["C 31%", "Em 12%"]);
    expect(group(html, "Also likely here")).toEqual(["C, 31%", "Em, 12%"]);
    expect(html).toContain("Keep <!-- -->G");
  });

  it("puts the alternatives before the suggestions, in one listbox", () => {
    const html = render(g);
    expect(html.match(/role="listbox"/g)).toHaveLength(1);
    expect(html.indexOf('aria-label="Also likely here"')).toBeLessThan(
      html.indexOf('aria-label="Suggested"'),
    );
  });

  it("shows the chord it replaced after trying C", () => {
    const c = pickAlternative(g, 1);
    const html = render(c);
    expect(html).toContain('value="C"');
    expect(shown(html, "Also likely here")).toEqual(["G 52%", "Em 12%"]);
    expect(html).toContain("Keep <!-- -->C");
  });

  it("shows the first guess's alternatives again after going back", () => {
    const back = pickAlternative(pickAlternative(g, 1), 1);
    expect(shown(render(back), "Also likely here")).toEqual([
      "C 31%",
      "Em 12%",
    ]);
  });

  it("keeps the mark of a held chord", () => {
    const held = guessed("(G)", 0.52, ["C", 0.31]);
    expect(render(pickAlternative(held, 0))).toContain('value="(C)"');
  });

  it("shows no alternatives and no Keep for a kept chord", () => {
    const html = render(keepChord(pickAlternative(g, 1)));
    expect(html).not.toContain("Also likely here");
    expect(html).not.toContain("Keep");
  });

  // Scenario "Typing Am over a highlighted G".
  it("says the other chords go when another chord is typed over it", () => {
    expect(render(g, "Am")).toContain(
      "Changes <!-- -->G<!-- --> to <b>Am</b> and drops the other chords",
    );
    expect(render(chord("G"), "Am")).not.toContain("drops");
    expect(render(g)).not.toContain("drops");
  });

  it("shows no alternatives for a new chord", () => {
    const html = render(null);
    expect(html).not.toContain("Also likely here");
    expect(shown(html, "Suggested").length).toBeGreaterThan(0);
  });
});
