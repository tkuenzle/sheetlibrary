import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { seedSong } from "../editor/seed-song";
import { SheetView } from "./sheet-view";
import { sheet } from "./test-sheets";

describe("SheetView", () => {
  it("renders the sheet as HTML, without scripts", () => {
    const html = renderToString(<SheetView sheet={seedSong} />);
    expect(html).toContain('<div class="sheet-view-label">Verse 1</div>');
    expect(html).toContain('<span class="sheet-view-chord">G7</span>');
    expect(html).toContain('<span class="sheet-view-text">wretch </span>');
    expect(html).not.toContain("<script");
  });

  // Scenario "Playing an imported sheet": on the play view and on paper.
  it("shows a chord with alternatives like any other, without them or a tint", () => {
    const guessed = {
      ...seedSong,
      sections: seedSong.sections.map((section) => ({
        ...section,
        lines: section.lines.map((line) => ({
          ...line,
          chords: line.chords.map((chord) => ({
            ...chord,
            likelihood: 0.52,
            alternatives: [{ root: "B", suffix: "m", likelihood: 0.31 }],
          })),
        })),
      })),
    };
    expect(renderToString(<SheetView sheet={guessed} />)).toBe(
      renderToString(<SheetView sheet={seedSong} />),
    );
  });

  it("passes the sizes the layout worked with to the CSS", () => {
    const html = renderToString(<SheetView sheet={seedSong} />);
    expect(html).toContain(
      "--sheet-view-chord-size:0.75em;--sheet-view-chord-space:0.4em",
    );
  });

  it("takes a font size, which every other size follows", () => {
    const html = renderToString(
      <SheetView sheet={seedSong} fontSize="calc(24px * 1.15)" />,
    );
    expect(html).toContain("--sheet-view-font-size:calc(24px * 1.15)");
    expect(renderToString(<SheetView sheet={seedSong} />)).not.toContain(
      "--sheet-view-font-size",
    );
  });

  it("marks a line of chords only", () => {
    const html = renderToString(
      <SheetView sheet={sheet(["Intro", "[G][C]", "Amazing"])} />,
    );
    expect(html).toContain('class="sheet-view-line is-chords-only"');
    expect(html.match(/is-chords-only/g)).toHaveLength(1);
  });

  it("gives a tight piece inside a word its dash and room", () => {
    const html = renderToString(
      <SheetView sheet={sheet([null, "Hal[F]le[Am]lu[F]jah"])} />,
    );
    expect(html).toMatch(
      /<span class="sheet-view-piece has-dash" style="min-width:[\d.]+em">/,
    );
  });

  describe("lyrics only", () => {
    const song = sheet(
      ["Intro", "[G] [C] [G] [D]"],
      [
        "Verse 1",
        "[G]Amazing [G7]grace",
        "That saved a [D]wretch",
        "[C][G][D]",
      ],
    );

    it("shows the labels and the lyrics, without chords", () => {
      const html = renderToString(<SheetView sheet={song} lyricsOnly />);
      expect(html).toContain('<div class="sheet-view-label">Verse 1</div>');
      expect(html).toContain(
        '<p class="sheet-view-line sheet-view-lyrics-line">Amazing grace</p>',
      );
      expect(html).not.toContain('class="sheet-view-chord');
      expect(html).not.toMatch(/>(G7|D)</);
    });

    it("leaves out lines of chords only, and a section of only such lines", () => {
      const html = renderToString(<SheetView sheet={song} lyricsOnly />);
      expect(html).not.toContain("Intro");
      expect(html.match(/<p /g)).toHaveLength(2);
    });

    it("keeps the font size", () => {
      const html = renderToString(
        <SheetView sheet={song} lyricsOnly fontSize="20px" />,
      );
      expect(html).toContain("--sheet-view-font-size:20px");
    });
  });
});
