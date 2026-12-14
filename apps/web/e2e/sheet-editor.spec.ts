import { expect, type Locator, type Page, test } from "@playwright/test";

import { harnessURL } from "./servers";

interface Sheet {
  sections: {
    label?: string;
    lines: {
      text: string;
      chords: {
        at: number;
        root: string;
        suffix?: string;
        bass?: string;
        mark?: "held" | "optional";
      }[];
    }[];
  }[];
}

// The editor is tested on the harness, a page that is never deployed.
test.use({ baseURL: harnessURL });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".chord-label").first()).toBeVisible();
});

test.describe("chords above their letters", () => {
  test("shows each chord above its letter without overlaps", async ({
    page,
  }) => {
    await expect(page.locator(".chord-label")).toHaveCount(24);
    await expect.poll(() => misplacedChords(page)).toEqual([]);
    await expect.poll(() => overlappingChords(page)).toEqual([]);
  });

  test("places the labels again when the font loads late", async ({ page }) => {
    // Hold back the font until the labels are placed with the fallback.
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*.woff2", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/");
    await expect(page.locator(".chord-label").first()).toBeVisible();
    expect(
      await page.evaluate(() =>
        [...document.fonts].every((font) => font.status !== "loaded"),
      ),
    ).toBe(true);

    release();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() =>
        [...document.fonts].some((font) => font.status === "loaded"),
      ),
    ).toBe(true);
    await expect.poll(() => misplacedChords(page)).toEqual([]);
  });

  test("keeps chords above their letters when lines wrap", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await clickChar(page, "before", "Amazing");
    await page.keyboard.type(" oh so very very");
    const wrapped = await lineHeight(page, 0);
    expect(wrapped).toBeGreaterThan((await lineHeight(page, 1)) * 1.5);
    await expect.poll(() => misplacedChords(page)).toEqual([]);
    await expect.poll(() => overlappingChords(page)).toEqual([]);
  });

  test("spreads lyrics for wide chords and piles", async ({ page }) => {
    await selectText(page, "grace, how sweet ");
    await page.keyboard.press("Backspace");
    await addChord(page, "the", 1, "Cmaj7");
    await addChord(page, "the", 2, "Dsus4");
    await expect.poll(() => misplacedChords(page)).toEqual([]);
    await expect.poll(() => overlappingChords(page)).toEqual([]);
    // The pile pushes the "h" past its last label.
    const c = await box(label(page, "C"));
    expect((await charBox(page, "the", 1)).left).toBeGreaterThanOrEqual(
      c.x + c.width,
    );
    expect((await firstSection(page))[0]).toBe(
      "[G]Amazing [G7][C]t[Cmaj7]h[Dsus4]e [G]sound",
    );
  });
});

test.describe("piles and chords on spaces", () => {
  test("starts the letter after a pile past its labels, with a dash", async ({
    page,
  }) => {
    await selectText(page, "grace, how sweet ");
    await page.keyboard.press("Backspace");
    const c = await box(label(page, "C"));
    const t = await charBox(page, "the", 0);
    const h = await charBox(page, "the", 1);
    expect(h.left).toBeGreaterThanOrEqual(c.x + c.width);
    await expect(page.locator(".chord-dash")).toHaveCount(1);
    const dash = await box(page.locator(".chord-dash"));
    expect(dash.x).toBeGreaterThanOrEqual(t.right);
    expect(dash.x + dash.width).toBeLessThanOrEqual(h.left);
    expect((await firstSection(page))[0]).toBe(
      "[G]Amazing [G7][C]the [G]sound",
    );
  });

  test("starts the word after a chord on a space past its label", async ({
    page,
  }) => {
    await addChord(page, "That", 4, "Am");
    const am = await box(label(page, "Am"));
    expect((await charBox(page, "saved", 0)).left).toBeGreaterThanOrEqual(
      am.x + am.width,
    );
    await expect(page.locator(".chord-dash")).toHaveCount(0);
    expect((await firstSection(page))[1]).toBe(
      "That[Am] saved a wretch like [D]me",
    );
  });

  test("keeps a gap with a dash at least 0.6em wide", async ({ page }) => {
    // Retyping "my" puts both chords on the new "m", in order.
    await addChord(page, "my heart", 0, "A");
    await addChord(page, "my heart", 1, "E");
    await selectText(page, "my");
    await page.keyboard.type("my");
    const m = await charBox(page, "my heart", 0);
    const y = await charBox(page, "my heart", 1);
    const fontSize = await page
      .locator(".ProseMirror")
      .evaluate((editor) => parseFloat(getComputedStyle(editor).fontSize));
    expect(y.left - m.right).toBeGreaterThanOrEqual(fontSize * 0.6 - 0.1);
    await expect(page.locator(".chord-dash")).toHaveCount(1);
    expect((await handBack(page))[1]?.[0]).toBe(
      "'Twas [G]grace that [G7]taught [A][E]my [Cmaj7]heart to [G]fear",
    );
  });

  test("shows a dash where long labels split a word", async ({ page }) => {
    await addChord(page, "the sound", 0, "Cmaj7");
    await addChord(page, "the sound", 1, "Dsus4");
    const t = await charBox(page, "the sound", 0);
    const h = await charBox(page, "the sound", 1);
    const cmaj7 = await box(label(page, "Cmaj7"));
    expect(h.left).toBeGreaterThanOrEqual(cmaj7.x + cmaj7.width);
    await expect(page.locator(".chord-dash")).toHaveCount(1);
    const dash = await box(page.locator(".chord-dash"));
    expect(dash.x).toBeGreaterThanOrEqual(t.right);
    expect(dash.x + dash.width).toBeLessThanOrEqual(h.left);
  });

  test("shows the caret where typed text appears in front of a pushed letter", async ({
    page,
  }) => {
    await addChord(page, "the sound", 0, "Cmaj7");
    await addChord(page, "the sound", 1, "Dsus4");
    const t = await charBox(page, "the sound", 0);
    const h = await charBox(page, "the sound", 1);
    await afterSelectionChange(page, () => page.mouse.click(h.left - 2, h.y));
    const caret = await caretBox(page);
    expect(Math.abs((caret?.left ?? 0) - t.right)).toBeLessThan(1);
    await page.keyboard.type("X");
    const x = await charBox(page, "tXhe", 1);
    expect(Math.abs(x.left - t.right)).toBeLessThan(1);
  });

  test("lets a single chord's label reach over the next letters", async ({
    page,
  }) => {
    await addChord(page, "wretch", 0, "Cmaj7");
    const cmaj7 = await box(label(page, "Cmaj7"));
    expect((await charBox(page, "wretch", 1)).left).toBeLessThan(
      cmaj7.x + cmaj7.width,
    );
  });

  test("shows a chord and the pushed word in the same frame", async ({
    page,
  }) => {
    await addChord(page, "That", 4, "Am");
    await clickLabel(page, "Am");
    await page.getByRole("button", { name: "Remove" }).click();
    await expect(label(page, "Am")).toHaveCount(0);
    // Undo, and read the layout before the browser gets to a new frame.
    const layout = await page.locator(".ProseMirror").evaluate((editor) => {
      const mac = /Mac|iP(hone|[oa]d)/.test(navigator.platform);
      editor.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "z",
          ctrlKey: !mac,
          metaKey: mac,
          bubbles: true,
          cancelable: true,
        }),
      );
      const am = [...document.querySelectorAll(".chord-label")].find(
        (label) => label.textContent === "Am",
      );
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let text: Text | null = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if ((node as Text).data.includes("saved")) text = node as Text;
      }
      if (!am || !text) return null;
      const range = document.createRange();
      const start = text.data.indexOf("saved");
      range.setStart(text, start);
      range.setEnd(text, start + 1);
      return {
        label: am.getBoundingClientRect().right,
        word: range.getBoundingClientRect().left,
      };
    });
    expect(layout).not.toBeNull();
    expect(layout?.word).toBeGreaterThanOrEqual(layout?.label ?? Infinity);
  });

  test("shows the caret at the end of a gap when it is clicked", async ({
    page,
  }) => {
    await selectText(page, "grace, how sweet ");
    await page.keyboard.press("Backspace");
    const t = await charBox(page, "the", 0);
    const h = await charBox(page, "the", 1);
    // The third click finds the caret there already. Clicks this far apart
    // don't count as a double click.
    for (const x of [t.right + 2, h.left - 2, t.right + 2]) {
      await afterSelectionChange(page, () => page.mouse.click(x, t.y));
      const caret = await caretBox(page);
      expect(Math.abs((caret?.left ?? 0) - h.left)).toBeLessThan(1);
      await page.keyboard.type("X");
      await expect(page.locator(".ProseMirror .line").first()).toContainText(
        "tXhe",
      );
      await page.keyboard.press("Backspace");
    }
  });

  test("lays out a long song once per edit", async ({ page }) => {
    // A pile and a chord on a space push letters, then the song is copied.
    await selectText(page, "grace, how sweet ");
    await page.keyboard.press("Backspace");
    await addChord(page, "That", 4, "Am");
    const html = await page.locator(".ProseMirror").innerHTML();
    await clickChar(page, "after", "believed", 7);
    for (let i = 0; i < 8; i++) await paste(page, "", html);
    await expect(page.locator(".chord-label")).toHaveCount(25 * 9);
    await expect(page.locator(".chord-dash")).toHaveCount(9);
    await clickChar(page, "before", "Amazing");
    // Chrome counts how often it lays out the page. Unlike time, the count
    // doesn't depend on how fast the machine is.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const layouts = async () => {
      const { metrics } = await cdp.send("Performance.getMetrics");
      return metrics.find((m) => m.name === "LayoutCount")?.value ?? NaN;
    };
    const before = await layouts();
    const edits = 20;
    await page.locator(".ProseMirror").evaluate((editor, edits) => {
      for (let i = 0; i < edits; i++) {
        const data = new DataTransfer();
        data.setData("text/plain", "x");
        editor.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    }, edits);
    expect((await layouts()) - before).toBeLessThanOrEqual(edits * 2);
  });
});

test.describe("adding and editing chords", () => {
  test("adds a chord with the keyboard", async ({ page }) => {
    await addChord(page, "wretch", 1, "Am");
    expect((await firstSection(page))[1]).toBe(
      "That saved a w[Am]retch like [D]me",
    );
  });

  test("edits the chord at the caret with the keyboard", async ({ page }) => {
    await clickChar(page, "before", "me");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(chordInput(page)).toHaveValue("D");
    await chordInput(page).fill("D7");
    await page.keyboard.press("Enter");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D7]me",
    );
  });

  test("closes the chord input with Escape", async ({ page }) => {
    await clickChar(page, "before", "wretch");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(chordInput(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(chordInput(page)).toHaveCount(0);
    await page.keyboard.type("x");
    expect((await firstSection(page))[1]).toBe(
      "That saved a xwretch like [D]me",
    );
  });

  // Scenario "Opening the chord input" (design-system).
  test("grows the chord input from its letter, and shrinks it back on Cancel", async ({
    page,
  }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await page.setViewportSize({ width: 1200, height: 800 });
    await clickChar(page, "before", "wretch");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(chordInput(page)).toBeFocused();
    const form = page.locator(".chord-input");
    expect(await chordInputAnimation(page)).toBe("overlay-grow-in");
    expect(
      await form.evaluate(
        (element) => getComputedStyle(element).transformOrigin,
      ),
    ).toBe("0px 0px");
    // Closed, it stays a moment to shrink, takes no input, and the focus is
    // already back in the editor.
    expect(
      await page.evaluate(() => {
        const cancel = [
          ...document.querySelectorAll(".chord-input button"),
        ].find((button) => button.textContent === "Cancel");
        if (!(cancel instanceof HTMLElement)) throw new Error("no Cancel");
        cancel.click();
        const closing = document.querySelector(".chord-input");
        return {
          animation: closing ? getComputedStyle(closing).animationName : "",
          inert: closing instanceof HTMLElement && closing.inert,
          focusInEditor:
            document.activeElement?.closest(".ProseMirror") !== null,
        };
      }),
    ).toEqual({
      animation: "overlay-grow-out",
      inert: true,
      focusInEditor: true,
    });
    await expect(form).toHaveCount(0);
  });

  test("changes and deletes a chord by clicking its label", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    await clickLabel(page, "G7");
    await chordInput(page).fill("C");
    await page.getByRole("button", { name: "Done" }).click();
    await clickLabel(page, "D");
    await page.getByRole("button", { name: "Remove" }).click();
    const [lines = []] = await handBack(page);
    expect(lines[0]).toBe("[G]Amazing [C]grace, how [C]sweet the [G]sound");
    expect(lines[1]).toBe("That saved a wretch like me");
  });

  test("keeps the section active after the chord input's buttons", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    for (const button of ["Cancel", "Done"]) {
      await clickLabel(page, "G7");
      await page.getByRole("button", { name: button }).click();
      await expect(chordInput(page)).toHaveCount(0);
      await expect(activeSection(page)).toContainText("Amazing grace");
      await expect(page.locator(".chord-label.is-dimmed")).toHaveCount(12);
    }
  });

  test("offers Remove only for a chord that is there", async ({ page }) => {
    await clickChar(page, "before", "Amazing", 2);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(chordInput(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await clickLabel(page, "G7");
    await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();
  });

  test("shows a chord in its canonical form", async ({ page }) => {
    await addChord(page, "That", 4, "Bb-7");
    await expect(page.locator(".chord-label", { hasText: "Bbm7" })).toHaveCount(
      1,
    );
    await clickLabel(page, "Bbm7");
    await expect(chordInput(page)).toHaveValue("Bbm7");
    await page.getByRole("button", { name: "Cancel" }).click();
    expect((await firstSection(page))[1]).toBe(
      "That[Bbm7] saved a wretch like [D]me",
    );
  });

  test("reads a held chord in round brackets", async ({ page }) => {
    await addChord(page, "That", 4, "(Bb-7)");
    await expect(
      page.locator(".chord-label", { hasText: "(Bbm7)" }),
    ).toHaveCount(1);
    await clickLabel(page, "(Bbm7)");
    await expect(chordInput(page)).toHaveValue("(Bbm7)");
    await page.getByRole("button", { name: "Cancel" }).click();
    expect((await firstSection(page))[1]).toBe(
      "That[(Bbm7)] saved a wretch like [D]me",
    );
  });

  test("reads an optional chord in square brackets", async ({ page }) => {
    await addChord(page, "That", 4, "[ G7 ]");
    await expect(page.locator(".chord-label", { hasText: "[G7]" })).toHaveCount(
      1,
    );
    expect((await firstSection(page))[1]).toBe(
      "That[<G7>] saved a wretch like [D]me",
    );
  });

  test("refuses brackets that don't match", async ({ page }) => {
    await addChord(page, "That", 4, "(C]");
    await expect(
      page.getByText("Type a chord, such as Am or G7."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D]me",
    );
  });

  test("keeps the input open with a note for text that isn't a chord", async ({
    page,
  }) => {
    const note = page.getByText("Type a chord, such as Am or G7.");
    await addChord(page, "That", 4, "N.C.");
    await expect(chordInput(page)).toBeFocused();
    await expect(note).toBeVisible();
    await expect(chordInput(page)).toHaveAttribute("aria-invalid", "true");
    await expect(chordInput(page)).toHaveAccessibleDescription(
      "Type a chord, such as Am or G7.",
    );
    // Pressing Done keeps the focus in the field, so a phone's keyboard
    // doesn't close and open again.
    await chordInput(page).evaluate((input) => {
      input.addEventListener("blur", () => {
        input.dataset.blurred = "";
      });
    });
    await page.getByRole("button", { name: "Done" }).click();
    await expect(note).toBeVisible();
    await expect(chordInput(page)).not.toHaveAttribute("data-blurred");

    // The note goes when the text changes.
    await page.keyboard.type("x");
    await expect(note).toHaveCount(0);
    await expect(chordInput(page)).not.toHaveAttribute("aria-invalid");

    await page.keyboard.press("Enter");
    await expect(note).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(chordInput(page)).toHaveCount(0);
    await expect(page.locator(".chord-label")).toHaveCount(24);
  });

  test("keeps the chord input inside the window", async ({ page }) => {
    await place(page, "Amazing", 0);
    // The chord at the end of a line, edited, so the form is at its widest.
    await press(page, label(page, "D"));
    const form = await box(page.locator(".chord-input"));
    const width = await page.evaluate(
      () => document.documentElement.clientWidth,
    );
    expect(form.x + form.width).toBeLessThanOrEqual(width);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });

  test("makes a section active on a click on one of its labels", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    const label = page.locator(".chord-label", { hasText: "Cmaj7" });
    const box = await label.boundingBox();
    if (!box) throw new Error("Cmaj7 has no box");
    await afterSelectionChange(page, () =>
      page.mouse.click(box.x + box.width / 2, box.y + box.height / 2),
    );
    await expect(activeSection(page)).toContainText("'Twas grace");
    await expect(chordInput(page)).toHaveCount(0);
    await clickLabel(page, "Cmaj7");
    await expect(chordInput(page)).toHaveValue("Cmaj7");
  });
});

test.describe("the chord input's preview and suggestions", () => {
  test("previews the chord in its canonical form", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await chordInput(page).fill("bb-7");
    await expect(preview(page)).toHaveText("Adds Bbm7");
    // Halfway text shows nothing, not even the note.
    await chordInput(page).fill("Cmx");
    await expect(preview(page)).toHaveText("");
    await expect(page.getByText("Type a chord, such as Am or G7.")).toHaveCount(
      0,
    );
  });

  test("previews a change to a chord", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    await clickLabel(page, "D");
    await expect(preview(page)).toHaveText("");
    await chordInput(page).fill("(bb-7)");
    await expect(preview(page)).toHaveText("Changes D to (Bbm7)");
  });

  test("suggests the sheet's chords, then the key's", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(suggestions(page).first()).toHaveText("G");
    // Am is in G major, and the sheet doesn't use it.
    const am = suggestion(page, "Am");
    await expect(am).toHaveAccessibleName("Am, not in this sheet yet");
    await expect(am).toHaveAttribute("data-new");
    await expect(
      page.locator(".chord-input-legend", { hasText: "Not in this sheet yet" }),
    ).toBeVisible();
    await expect(suggestion(page, "G")).not.toHaveAttribute("data-new");
  });

  test("narrows the suggestions and completes the text", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await chordInput(page).fill("d");
    await expect(suggestions(page).first()).toHaveText("D");
    for (const chord of ["D7", "Dsus4", "Dm"]) {
      await expect(suggestion(page, chord)).toHaveCount(1);
    }
    await expect(suggestion(page, "G")).toHaveCount(0);
  });

  test("adds a suggestion on a click or tap", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await press(page, suggestion(page, "D"));
    await expect(chordInput(page)).toHaveCount(0);
    expect((await firstSection(page))[1]).toBe(
      "That saved a w[D]retch like [D]me",
    );
  });

  test("keeps a typed mark on the picked chord", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await chordInput(page).fill("(d");
    await press(page, suggestion(page, "D7"));
    expect((await firstSection(page))[1]).toBe(
      "That saved a w[(D7)]retch like [D]me",
    );
  });

  test("picks a suggestion with the arrow keys and Enter", async ({ page }) => {
    await clickChar(page, "before", "wretch", 1);
    await page.keyboard.press("ControlOrMeta+k");
    await chordInput(page).fill("d");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(suggestions(page).nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const chosen = await suggestions(page).nth(1).textContent();
    await page.keyboard.press("Enter");
    await expect(chordInput(page)).toHaveCount(0);
    expect((await firstSection(page))[1]).toBe(
      `That saved a w[${chosen ?? ""}]retch like [D]me`,
    );
  });
});

test.describe("adding chords by mouse", () => {
  test.skip(({ hasTouch }) => hasTouch, "Needs a mouse");

  test("shows a caret in front of the letter and a + under it", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    await page.mouse.move(...(await below(page, "wretch", 1)));
    const r = await charBox(page, "wretch", 1);
    const caret = await box(page.locator(".chord-drop-caret"));
    expect(Math.abs(caret.x - r.left)).toBeLessThan(2);
    expect(Math.abs(caret.y - r.top)).toBeLessThan(2);
    const plus = await box(page.locator(".chord-add"));
    expect(Math.abs(plus.x + plus.width / 2 - caret.x)).toBeLessThan(2);
    expect(plus.y).toBeGreaterThanOrEqual(r.bottom - 1);
    await page.mouse.move(r.left + 1, r.y);
    await expect(page.locator(".chord-add")).toHaveCount(0);
    await expect(page.locator(".chord-drop-caret")).toHaveCount(0);
  });

  test("shows no + below another section", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    await page.mouse.move(...(await below(page, "Twas", 1)));
    await nextLayout(page);
    await expect(page.locator(".chord-add")).toHaveCount(0);
  });

  test("adds a chord on a letter, in one undo step, keeping the caret", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    await addBelow(page, "wretch", 1, "Am");
    const r = await charBox(page, "wretch", 1);
    const am = await box(label(page, "Am"));
    expect(Math.abs(am.x - r.left)).toBeLessThan(2);
    await expect(activeSection(page)).toContainText("Amazing grace");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator(".chord-label", { hasText: "Am" })).toHaveCount(
      0,
    );
    await page.keyboard.type("X");
    const [lines = []] = await handBack(page);
    expect(lines[0]).toBe("X[G]Amazing [G7]grace, how [C]sweet the [G]sound");
    expect(lines[1]).toBe("That saved a wretch like [D]me");
  });

  test("adds a chord after the chords on a letter", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    await addBelow(page, "grace", 0, "C");
    expect((await firstSection(page))[0]).toBe(
      "[G]Amazing [G7][C]grace, how [C]sweet the [G]sound",
    );
  });

  test("adds a chord at the end of a line", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    const e = await charBox(page, "me", 1);
    await page.mouse.click(e.right + 20, e.bottom + 6);
    await chordInput(page).fill("A");
    await page.keyboard.press("Enter");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D]me[A]",
    );
  });

  test("places the caret on a click on the lyrics", async ({ page }) => {
    await clickChar(page, "before", "wretch");
    await expect(chordInput(page)).toHaveCount(0);
    await page.keyboard.type("X");
    expect((await firstSection(page))[1]).toBe(
      "That saved a Xwretch like [D]me",
    );
  });
});

test.describe("tapping below the lyrics", () => {
  test("places the caret", async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo), "Needs touch");
    await clickChar(page, "before", "Amazing");
    const r = await charBox(page, "wretch", 1);
    await afterSelectionChange(page, () =>
      page.touchscreen.tap(r.left + 1, r.bottom + 6),
    );
    await expect(page.locator(".chord-add")).toHaveCount(0);
    await expect(chordInput(page)).toHaveCount(0);
    await page.keyboard.type("X");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wXretch like [D]me",
    );
  });
});

test.describe("editing lyrics", () => {
  test("moves the caret past a chord with one arrow press", async ({
    page,
  }) => {
    await clickChar(page, "before", "Amazing");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("X");
    expect((await firstSection(page))[0]).toMatch(/^\[G\]AXmazing/);
  });

  test("rescues a chord and undoes it in one step", async ({ page }) => {
    await selectText(page, "me");
    await page.keyboard.type("you");
    await expect.poll(() => misplacedChords(page)).toEqual([]);
    await page.keyboard.press("ControlOrMeta+z");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D]me",
    );
  });
});

test.describe("handing back the sheet", () => {
  test("hands back an unchanged sheet as it was, and loads it again", async ({
    page,
  }) => {
    const before = await handBack(page);
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.locator(".chord-label")).toHaveCount(24);
    expect(await handBack(page)).toEqual(before);
    expect(before[0]?.[3]).toBe("Was [Em]blind, but [D]now I [G]see");
  });

  test("drops empty lines from the active section", async ({ page }) => {
    await clickChar(page, "after", "sound", 4);
    await page.keyboard.press("Enter");
    const [first = []] = await handBack(page);
    expect(first).toHaveLength(4);
  });
});

test.describe("changes and read-only", () => {
  test("reports every change to the sheet", async ({ page }) => {
    const changes = page.getByTestId("changes");
    await expect(changes).toHaveText("0");
    await place(page, "wretch", 0);
    await page.keyboard.type("x");
    await expect(changes).toHaveText("1");
    await page.keyboard.type("y");
    await expect(changes).toHaveText("2");
  });

  test("ends editing and refuses edits when read-only", async ({ page }) => {
    await place(page, "wretch", 0);
    await expect(activeSection(page)).toHaveCount(1);
    await page.getByLabel("Read-only").check();
    await expect(activeSection(page)).toHaveCount(0);
    await expect(toolbar(page)).toBeHidden();
    const changes = await page.getByTestId("changes").textContent();
    await page.keyboard.type("x");
    // Clicks where the label is: outside the active section, labels let
    // clicks through to the lyrics.
    const d = await box(label(page, "D"));
    await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
    await expect(chordInput(page)).toHaveCount(0);
    await expect(activeSection(page)).toHaveCount(0);
    await expect(page.getByTestId("changes")).toHaveText(changes ?? "");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D]me",
    );
  });
});

test.describe("the active section", () => {
  test("follows the caret into the next section", async ({ page }) => {
    await clickChar(page, "before", "Was blind");
    await expect(activeSection(page)).toContainText("Amazing grace");
    await afterSelectionChange(page, () => page.keyboard.press("ArrowDown"));
    await expect(activeSection(page)).toContainText("'Twas grace");
    await expect(page.locator(".section").first()).not.toHaveClass(/is-active/);
  });

  test("keeps a selection inside its section", async ({ page }) => {
    // The active section's lines are taller, so make it active first.
    await clickChar(page, "before", "blind");
    const from = await charBox(page, "blind", 0);
    const to = await charBox(page, "Twas", 2);
    await page.mouse.move(from.left + 1, from.y);
    await page.mouse.down();
    await page.mouse.move(to.left + 1, to.y, { steps: 5 });
    await afterSelectionChange(page, () => page.mouse.up());
    await page.keyboard.type("X");
    const [first = [], second = []] = await handBack(page);
    expect(first[3]).toBe("Was [Em][D][G]X");
    expect(second[0]).toBe(
      "'Twas [G]grace that [G7]taught my [Cmaj7]heart to [G]fear",
    );
  });
});

test.describe("finishing a section", () => {
  test("drops an empty line when the caret leaves", async ({ page }) => {
    await clickChar(page, "after", "sound", 4);
    await page.keyboard.press("Enter");
    await expect(linesOf(page, 0)).toHaveCount(5);
    await clickChar(page, "before", "Twas");
    await expect(linesOf(page, 0)).toHaveCount(4);
  });

  test("removes an emptied section on Escape", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Escape");
    await expect(page.locator(".section")).toHaveCount(1);
    const sections = await handBack(page);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.[0]).toMatch(/^'Twas/);
  });

  test("keeps the section active while the chord input is open", async ({
    page,
  }) => {
    await clickChar(page, "after", "sound", 4);
    await page.keyboard.press("Enter");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(chordInput(page)).toBeFocused();
    await expect(activeSection(page)).toContainText("Amazing grace");
    await expect(linesOf(page, 0)).toHaveCount(5);
    await page.keyboard.press("Escape");
    await expect(linesOf(page, 0)).toHaveCount(5);
  });
});

test.describe("section breaks", () => {
  test("splits a section on Enter on an empty line", async ({ page }) => {
    await clickChar(page, "after", "me", 1);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("X");
    const sections = await handBack(page);
    expect(sections.map((lines) => lines.length)).toEqual([2, 2, 4]);
    expect(sections[1]?.[0]).toBe(
      "XI [G]once was [G7]lost, but [C]now am [G]found",
    );
  });

  test("joins a section with the one before on Backspace", async ({ page }) => {
    await clickChar(page, "before", "'Twas");
    await page.keyboard.press("Backspace");
    await expect(page.locator(".section")).toHaveCount(1);
    expect((await handBack(page)).map((lines) => lines.length)).toEqual([8]);
  });

  test("makes sections from pasted text with blank lines", async ({ page }) => {
    await clickChar(page, "before", "Amazing");
    await paste(page, "a\nb\n\nc");
    const sections = await handBack(page);
    expect(sections.map((lines) => lines.length)).toEqual([2, 4, 4]);
    expect(sections[0]).toEqual(["a", "b"]);
    expect(sections[1]?.[0]).toMatch(/^c\[G\]Amazing/);
  });
});

test.describe("undo across sections", () => {
  test("brings back a removed section in one step", async ({ page }) => {
    const before = await handBack(page);
    await page.getByRole("button", { name: "Edit" }).click();
    await clickChar(page, "before", "Amazing");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await clickChar(page, "before", "Twas");
    await expect(page.locator(".section")).toHaveCount(1);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator(".section")).toHaveCount(2);
    expect(await handBack(page)).toEqual(before);
  });
});

test.describe("dragging chords", () => {
  test("moves a chord onto a letter, in one undo step", async ({
    page,
  }, testInfo) => {
    await clickChar(page, "before", "Amazing");
    const target = await charBox(page, "wretch", 0);
    const drag = await startDrag(page, label(page, "D"), isPhone(testInfo));
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await expect(page.locator(".chord-drop-caret")).toBeVisible();
    await drag.release();
    await expect(page.locator(".chord-drop-caret")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await page.keyboard.type("X");
    const [lines = []] = await handBack(page);
    expect(lines[0]).toBe("X[G]Amazing [G7]grace, how [C]sweet the [G]sound");
    expect(lines[1]).toBe("That saved a [D]wretch like me");
  });

  test("cancels a drag on Escape", async ({ page }, testInfo) => {
    await clickChar(page, "before", "Amazing");
    const target = await charBox(page, "wretch", 0);
    const drag = await startDrag(page, label(page, "D"), isPhone(testInfo));
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await page.keyboard.press("Escape");
    await expect(page.locator(".chord-drop-caret")).toHaveCount(0);
    await drag.release();
    await expect(activeSection(page)).toContainText("Amazing grace");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wretch like [D]me",
    );
  });

  test("closes the chord input when a drag starts", async ({
    page,
  }, testInfo) => {
    await clickChar(page, "before", "Amazing");
    // The input opens below its chord, so use one below the dragged chord.
    await clickLabel(page, "Em");
    await chordInput(page).fill("Am");
    const target = await charBox(page, "wretch", 0);
    const drag = await startDrag(page, label(page, "D"), isPhone(testInfo));
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await expect(chordInput(page)).toHaveCount(0);
    await drag.release();
    const [lines = []] = await handBack(page);
    expect(lines[1]).toBe("That saved a [D]wretch like me");
    expect(lines[3]).toBe("Was [Em]blind, but [D]now I [G]see");
  });

  test("only drops in the active section", async ({ page }, testInfo) => {
    await clickChar(page, "before", "Amazing");
    const target = await charBox(page, "Twas", 0);
    const drag = await startDrag(page, label(page, "D"), isPhone(testInfo));
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await expect(page.locator(".chord-drop-caret")).toHaveCount(0);
    await drag.release();
    await expect(activeSection(page)).toContainText("Amazing grace");
    const [first = [], second = []] = await handBack(page);
    expect(first[1]).toBe("That saved a wretch like [D]me");
    expect(second[0]).toMatch(/^'Twas \[G\]grace/);
  });

  test("reorders a pile", async ({ page }, testInfo) => {
    await selectText(page, "grace, how sweet the ");
    await page.keyboard.press("Backspace");
    const g7 = await box(label(page, "G7"));
    const drag = await startDrag(page, label(page, "C"), isPhone(testInfo));
    await drag.moveLabelTo(g7.x, g7.y);
    const caret = await box(page.locator(".chord-drop-caret"));
    expect(Math.abs(caret.y - g7.y)).toBeLessThan(2);
    expect(caret.x).toBeLessThan(g7.x);
    await drag.release();
    expect((await firstSection(page))[0]).toBe("[G]Amazing [C][G7][G]sound");
  });

  test("drops a chord into a pile", async ({ page }, testInfo) => {
    await selectText(page, "grace, how sweet the ");
    await page.keyboard.press("Backspace");
    const c = await box(label(page, "C"));
    const drag = await startDrag(page, label(page, "G"), isPhone(testInfo));
    await drag.moveLabelTo(c.x - 2, c.y);
    await drag.release();
    expect((await firstSection(page))[0]).toBe("Amazing [G7][G][C][G]sound");
  });

  test("scrolls the page near the window's edge", async ({
    page,
  }, testInfo) => {
    // Tall enough that, scrolled to the end, the last line is clear of the
    // zone at the top. On touch, the page ends with room for the toolbar.
    await page.setViewportSize({ width: 412, height: 280 });
    const chord = label(page, "Cmaj7");
    await page.evaluate(
      (top) => {
        window.scrollBy(0, top - 60);
      },
      (await box(chord)).y,
    );
    await clickChar(page, "before", "Twas");
    const drag = await startDrag(page, chord, isPhone(testInfo));
    await drag.moveTo({ x: 100, y: 275 });
    await expect(page.locator(".chord-label.is-dragging")).toHaveCount(1);
    await page.waitForFunction(
      () =>
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1,
    );
    const target = await charBox(page, "The hour", 0);
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await drag.release();
    const [, second = []] = await handBack(page);
    expect(second[0]).not.toContain("Cmaj7");
    expect(second[3]).toBe("[Cmaj7]The [Em]hour I [D]first be[G]lieved");
  });

  test("drops a chord on the letter after a pile", async ({
    page,
  }, testInfo) => {
    await selectText(page, "grace, how sweet ");
    await page.keyboard.press("Backspace");
    const target = await charBox(page, "the", 1);
    const drag = await startDrag(page, label(page, "G"), isPhone(testInfo));
    await drag.moveLabelTo(target.left, target.top - drag.height);
    await drag.release();
    expect((await firstSection(page))[0]).toBe(
      "Amazing [G7][C]t[G]he [G]sound",
    );
  });
});

test.describe("dragging by touch", () => {
  test("lifts the label and the caret above the finger", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo), "touch only");
    await clickChar(page, "before", "Amazing");
    const chord = label(page, "D");
    const before = await box(chord);
    const drag = await startDrag(page, chord, true);
    const lift = await liftOf(page);
    const lifted = await box(chord);
    expect(lifted.y).toBeCloseTo(before.y - lift, 0);
    // The label slid up while the finger held still, and the caret followed.
    const caret = await box(page.locator(".chord-drop-caret"));
    expect(caret.y).toBeGreaterThanOrEqual(lifted.y + lifted.height - 1);
    expect(caret.y + caret.height).toBeLessThan(drag.pointer().y);
    await drag.release();
  });

  test("lifts the label at once with reduced motion", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo), "touch only");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await clickChar(page, "before", "Amazing");
    const chord = label(page, "D");
    const before = await box(chord);
    const drag = await startDrag(page, chord, true);
    expect(
      await chord.evaluate(
        (label) => getComputedStyle(label).transitionDuration,
      ),
    ).toBe("0s");
    expect((await box(chord)).y).toBeCloseTo(
      before.y - (await liftOf(page)),
      0,
    );
    await drag.release();
  });

  test("drops on the letter under the label, not under the finger", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo), "touch only");
    await clickChar(page, "before", "Amazing");
    const target = await charBox(page, "wretch", 0);
    const drag = await startDrag(page, label(page, "D"), true);
    await drag.moveLabelTo(target.left, target.top - drag.height);
    expect(drag.pointer().y).toBeGreaterThan(target.bottom);
    await drag.release();
    expect((await firstSection(page))[1]).toBe(
      "That saved a [D]wretch like me",
    );
  });

  test("keeps a label dragged by mouse under the pointer", async ({
    page,
  }, testInfo) => {
    test.skip(isPhone(testInfo), "mouse only");
    await clickChar(page, "before", "Amazing");
    const chord = label(page, "D");
    const drag = await startDrag(page, chord, false);
    const dragged = await box(chord);
    const { x, y } = drag.pointer();
    expect(x).toBeGreaterThanOrEqual(dragged.x);
    expect(x).toBeLessThanOrEqual(dragged.x + dragged.width);
    expect(y).toBeGreaterThanOrEqual(dragged.y);
    expect(y).toBeLessThanOrEqual(dragged.y + dragged.height);
    await drag.release();
  });

  test("scrolls up when the label nears the window's top", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo), "touch only");
    await page.setViewportSize({ width: 412, height: 300 });
    const chord = label(page, "Cmaj7");
    const scrollLabelTo100 = async () => {
      await page.evaluate(
        (top) => {
          window.scrollBy(0, top - 100);
        },
        (await box(chord)).y,
      );
    };
    await scrollLabelTo100();
    await clickChar(page, "before", "Twas");
    // Again: the room for the active section's move buttons pushed it down.
    await scrollLabelTo100();
    const scrolled = await page.evaluate(() => window.scrollY);
    const drag = await startDrag(page, chord, true);
    // Well outside the 48px zone at the top.
    expect(drag.pointer().y).toBeGreaterThan(90);
    await page.waitForFunction(
      (before) => window.scrollY < before - 20,
      scrolled,
    );
    await drag.release();
  });
});

test.describe("section labels", () => {
  test("sit above the lyrics, inside the section", async ({ page }) => {
    await expect(page.locator(".section-label")).toHaveText([
      "Verse 1",
      "Verse 2",
    ]);
    for (const section of await page.locator(".section").all()) {
      const outer = await box(section);
      const label = await box(section.locator(".section-label"));
      const line = await box(section.locator(".line").first());
      expect(label.y + label.height).toBeLessThanOrEqual(line.y);
      expect(label.y).toBeGreaterThanOrEqual(outer.y);
      expect(label.x).toBeGreaterThanOrEqual(outer.x);
    }
  });

  test("keep the lyrics in place when a section becomes active", async ({
    page,
  }) => {
    await splitAfterMe(page);
    await place(page, "Amazing", 0);
    const offset = () =>
      page
        .locator(".section")
        .nth(1)
        .evaluate(
          (section) =>
            (section.querySelector(".line")?.getBoundingClientRect().top ?? 0) -
            section.getBoundingClientRect().top,
        );
    const before = await offset();
    await place(page, "once", 0);
    await expect(activeSection(page)).toContainText("once");
    expect(await offset()).toBe(before);
  });

  test("show Add label only in the active section", async ({ page }) => {
    // The new section after the split has no label and is active.
    await splitAfterMe(page);
    expect(await labelRows(page)).toEqual(["Verse 1", "", "Verse 2"]);
    await expect(addLabel(page)).toHaveAccessibleName("Add label");
    await expect(
      page.locator(".section").nth(1).locator(".section-label-add"),
    ).toHaveCount(1);
    await place(page, "Amazing", 0);
    await expect(page.locator(".section-label-add")).toHaveCount(0);
  });

  // The word comes from the app; the package holds no UI text.
  test("show no Add label text without the app's word", async ({ page }) => {
    await splitAfterMe(page);
    await page.locator(".chord-editor").evaluate((editor: HTMLElement) => {
      editor.style.setProperty("--chord-editor-add-label", "initial");
    });
    await expect(addLabel(page)).toHaveAccessibleName("");
  });

  test("are read before the lyrics", async ({ page }) => {
    await expect(page.locator(".section").first()).toMatchAriaSnapshot(`
      - text: Verse 1
      - paragraph: /Amazing grace/
    `);
  });

  test("don't take the caret", async ({ page }) => {
    await clickChar(page, "before", "Twas");
    await page.keyboard.press("Home");
    await afterSelectionChange(page, () => page.keyboard.press("ArrowLeft"));
    await expect(activeSection(page)).toContainText("Amazing");
    await page.keyboard.type("X");
    expect((await firstSection(page))[3]).toBe(
      "Was [Em]blind, but [D]now I [G]seeX",
    );
  });

  test("are edited in place, in one undo step", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await expect(labelField(page)).toHaveValue("Verse 2");
    await labelField(page).fill("Chorus");
    await page.keyboard.press("Enter");
    await expect(labelField(page)).toHaveCount(0);
    expect(await labelRows(page)).toEqual(["Verse 1", "Chorus"]);
    await page.keyboard.press("ControlOrMeta+z");
    expect(await labelRows(page)).toEqual(["Verse 1", "Verse 2"]);
  });

  test("keep their text on Escape", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await labelField(page).fill("Chorus");
    await page.keyboard.press("Escape");
    await expect(labelField(page)).toHaveCount(0);
    expect(await labelRows(page)).toEqual(["Verse 1", "Verse 2"]);
    await expect(activeSection(page)).toContainText("Twas");
  });

  test("are kept on a click elsewhere", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await labelField(page).fill("Chorus");
    await place(page, "relieved", 0);
    await expect(labelField(page)).toHaveCount(0);
    expect(await labelRows(page)).toEqual(["Verse 1", "Chorus"]);
  });

  test("are removed when the field is emptied", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await labelField(page).fill("");
    await page.keyboard.press("Enter");
    await expect(addLabel(page)).toBeVisible();
    expect(await handedBackLabels(page)).toEqual(["Verse 1", null]);
  });

  test("are cleaned up and take at most 40 characters", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await labelField(page).fill("  Chorus   two  ");
    await page.keyboard.press("Enter");
    expect(await labelRows(page)).toEqual(["Verse 1", "Chorus two"]);
    await openLabel(page, 1);
    await labelField(page).pressSequentially("x".repeat(45));
    await expect(labelField(page)).toHaveValue("x".repeat(40));
  });

  test("of another section only make it active", async ({ page }) => {
    await place(page, "Amazing", 0);
    await press(page, page.locator(".section-label").nth(1));
    await expect(activeSection(page)).toContainText("Twas");
    await expect(labelField(page)).toHaveCount(0);
  });

  test("open with Ctrl+Shift+L and give the caret back", async ({ page }) => {
    await place(page, "blind", 0);
    await page.keyboard.press("ControlOrMeta+Shift+l");
    await expect(labelField(page)).toBeFocused();
    await labelField(page).fill("Chorus");
    await page.keyboard.press("Enter");
    expect(await labelRows(page)).toEqual(["Chorus", "Verse 2"]);
    await page.keyboard.type("X");
    expect((await firstSection(page))[3]).toBe(
      "Was X[Em]blind, but [D]now I [G]see",
    );
  });

  test("suggest parts, narrowed by what is typed", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await expect(suggestions(page)).toHaveText([
      "Intro",
      "Verse",
      "Pre-chorus",
      "Chorus",
      "Bridge",
      "Solo",
      "Outro",
    ]);
    await labelField(page).fill("ch");
    await expect(suggestions(page)).toHaveText(["Pre-chorus", "Chorus"]);
  });

  test("are set by picking a suggestion", async ({ page }) => {
    await place(page, "Twas", 0);
    await openLabel(page, 1);
    await press(page, suggestions(page).filter({ hasText: /^Chorus$/ }));
    await expect(labelField(page)).toHaveCount(0);
    expect(await labelRows(page)).toEqual(["Verse 1", "Chorus"]);
    await openLabel(page, 1);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    expect(await labelRows(page)).toEqual(["Verse 1", "Verse"]);
  });

  test("of the section before are kept when joining", async ({ page }) => {
    await place(page, "'Twas", 0);
    await page.keyboard.press("Backspace");
    await expect(page.locator(".section")).toHaveCount(1);
    expect(await labelRows(page)).toEqual(["Verse 1"]);
    await page.keyboard.press("ControlOrMeta+z");
    expect(await labelRows(page)).toEqual(["Verse 1", "Verse 2"]);
  });
});

test.describe("forced colors", () => {
  test.use({ forcedColors: "active" });

  test("keeps an outline on the selected chord only", async ({ page }) => {
    await place(page, "Amazing", 0);
    await press(page, label(page, "G7"));
    await expect(chordInput(page)).toBeFocused();
    const outlines = await page
      .locator(".chord-label")
      .evaluateAll((labels) =>
        labels.map((label) => [
          label.textContent,
          getComputedStyle(label).outlineStyle,
        ]),
      );
    expect(outlines.filter(([, style]) => style !== "none")).toEqual([
      ["G7", "solid"],
    ]);
  });
});

test.describe("the section toolbar", () => {
  test("shows beside the active section only, with a mouse", async ({
    page,
  }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await expect(toolbar(page)).toHaveCount(0);
    await clickChar(page, "before", "Twas");
    const section = await box(activeSection(page));
    const bar = await box(toolbar(page));
    expect(bar.x + bar.width).toBeLessThanOrEqual(section.x);
    expect(Math.abs(bar.y - section.y)).toBeLessThan(1);
    for (const button of await toolbar(page).getByRole("button").all()) {
      expect((await box(button)).height).toBeGreaterThanOrEqual(44);
    }
    await expect(addChordButton(page)).toBeVisible();
    await expect(moveButton(page, "up")).toBeEnabled();
    await expect(moveButton(page, "down")).toBeDisabled();
    const amazing = await charBox(page, "Amazing", 0);
    await page.mouse.move(amazing.left + 1, amazing.y);
    await expect(toolbar(page)).toHaveCount(1);
    expect((await box(toolbar(page))).y).toBe(bar.y);
  });

  test("shows its button's name in a tooltip, with a mouse", async ({
    page,
  }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await clickChar(page, "before", "Twas");
    await addChordButton(page).hover();
    const tooltip = page.locator(".tooltip", { hasText: "Add chord" });
    await expect(tooltip).toBeVisible();
    const bar = await box(toolbar(page));
    expect((await box(tooltip)).x).toBeGreaterThanOrEqual(bar.x + bar.width);
  });

  test("stays in view while a tall section scrolls, with a mouse", async ({
    page,
  }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await clickChar(page, "before", "Twas");
    await page.setViewportSize({ width: 1000, height: 260 });
    const section = activeSection(page);
    // Scrolls the section's last line to the bottom of the window.
    await page.evaluate(() => {
      const lines = document.querySelectorAll(".section.is-active .line");
      lines[lines.length - 1]?.scrollIntoView({ block: "end" });
    });
    await nextLayout(page);
    const bar = await box(toolbar(page));
    const around = await box(section);
    expect(around.y).toBeLessThan(0);
    expect(bar.y).toBeGreaterThanOrEqual(0);
    expect(bar.y + bar.height).toBeLessThanOrEqual(260);
    expect(bar.y + bar.height).toBeLessThanOrEqual(
      around.y + around.height + 1,
    );
    expect(bar.x + bar.width).toBeLessThanOrEqual(around.x);
  });

  test("is docked in a narrow window, with a mouse", async ({ page }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await page.setViewportSize({ width: 600, height: 800 });
    await clickChar(page, "before", "Twas");
    const bar = await box(toolbar(page));
    const gap = 800 - (bar.y + bar.height);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(20);
    await expect(toolbar(page)).toContainText("Move");
  });

  test("docks and undocks without a frame in between", async ({ page }) => {
    test.skip(await isTouch(page), "Needs a mouse");
    await page.setViewportSize({ width: 700, height: 800 });
    await clickChar(page, "before", "Twas");
    // Each frame, whether the toolbar is docked and how it is laid out:
    // the vertical one beside the section, or the wide one docked.
    await page.evaluate(() => {
      const frames: string[] = [];
      Object.assign(window, { toolbarFrames: frames });
      const log = () => {
        const track = document.querySelector("[data-section-toolbar]");
        const bar = track?.querySelector("[role=toolbar]");
        if (track && bar) {
          const { width, height } = bar.getBoundingClientRect();
          const docked = track.hasAttribute("data-docked");
          frames.push(
            `${docked ? "docked" : "beside"} ${width > height ? "wide" : "tall"}`,
          );
        }
        requestAnimationFrame(log);
      };
      requestAnimationFrame(log);
    });
    for (const width of [640, 700]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(150);
    }
    const frames = await page.evaluate(
      () => (window as unknown as { toolbarFrames: string[] }).toolbarFrames,
    );
    expect(new Set(frames)).toEqual(new Set(["beside tall", "docked wide"]));
  });

  test("labels the move buttons when docked", async ({ page }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    await tapChar(page, "Twas", 0);
    await expect(toolbar(page)).toContainText("Move");
    await expect(toolbar(page)).not.toContainText("of 2");
    await expect(
      page.getByRole("toolbar", { name: "Section 2 of 2" }),
    ).toBeVisible();
  });

  test("is docked at the bottom of the window on touch", async ({ page }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    await tapChar(page, "Twas", 0);
    const height = page.viewportSize()?.height ?? 0;
    const atBottom = async () => {
      const bar = await box(toolbar(page));
      const gap = height - (bar.y + bar.height);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(20);
    };
    await atBottom();
    expect((await box(addChordButton(page))).height).toBeGreaterThanOrEqual(44);
    await page.evaluate(() => {
      window.scrollBy(0, 80);
    });
    await nextLayout(page);
    await atBottom();
    await expect(toolbar(page)).toHaveCount(1);
  });

  test("keeps the caret above the docked toolbar", async ({ page }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    const height = page.viewportSize()?.height ?? 0;
    // The line near the window's bottom, where the toolbar will be.
    const r = await charBox(page, "relieved", 0);
    await page.evaluate(
      (y) => {
        window.scrollBy(0, y);
      },
      r.y - (height - 25),
    );
    await tapChar(page, "relieved", 0);
    await nextLayout(page);
    const caret = await caretLineBox(page);
    const bar = await box(toolbar(page));
    expect(caret.y + caret.height).toBeLessThanOrEqual(bar.y);
  });

  test("docks the chord input in place of the toolbar", async ({ page }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    await tapChar(page, "wretch", 1);
    await press(page, addChordButton(page));
    // Once it has slid in.
    await page
      .locator(".chord-input")
      .evaluate((form) =>
        Promise.all(form.getAnimations().map((a) => a.finished)),
      );
    const form = await box(page.locator(".chord-input"));
    const size = page.viewportSize() ?? { width: 0, height: 0 };
    const gap = size.height - (form.y + form.height);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(20);
    expect(form.x).toBe(0);
    expect(form.width).toBe(size.width);
    // The letter stays above it, and the toolbar makes way.
    const letter = await charBox(page, "wretch", 1);
    expect(letter.bottom).toBeLessThanOrEqual(form.y);
    await expect(toolbar(page)).toBeHidden();
    await press(page, suggestion(page, "D"));
    await expect(chordInput(page)).toHaveCount(0);
    await expect(toolbar(page)).toBeVisible();
  });

  test("slides the docked chord input in and out", async ({ page }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    await tapChar(page, "wretch", 1);
    await press(page, addChordButton(page));
    expect(await chordInputAnimation(page)).toBe("chord-input-in");
    // Closed, it stays a moment to slide out, and takes no input.
    expect(await cancelChordInput(page)).toEqual({
      shown: true,
      closing: true,
      animation: "chord-input-out",
    });
    await expect(page.locator(".chord-input")).toHaveCount(0);
    await expect(toolbar(page)).toBeVisible();
  });

  test("opens and closes the docked chord input at once with reduced motion", async ({
    page,
  }) => {
    test.skip(!(await isTouch(page)), "Needs touch");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tapChar(page, "wretch", 1);
    await press(page, addChordButton(page));
    expect(
      await page
        .locator(".chord-input")
        .evaluate((form) => getComputedStyle(form).animationDuration),
    ).toBe("0s");
    // The slide out takes no time, so it is gone at once.
    await cancelChordInput(page);
    await expect(page.locator(".chord-input")).toHaveCount(0, {
      timeout: 250,
    });
  });

  test("disables moving the first section up", async ({ page }) => {
    await place(page, "Amazing", 0);
    await expect(moveButton(page, "up")).toBeDisabled();
    await expect(moveButton(page, "down")).toBeEnabled();
  });

  test("has no move buttons with a single section", async ({ page }) => {
    await place(page, "'Twas", 0);
    await page.keyboard.press("Backspace");
    await expect(page.locator(".section")).toHaveCount(1);
    await expect(moveButton(page, "up")).toBeHidden();
    await expect(addChordButton(page)).toBeVisible();
  });

  test("moves a section up, keeping the caret and the active section", async ({
    page,
  }) => {
    await splitAfterMe(page);
    await place(page, "Was ", 3);
    await press(page, moveButton(page, "up"));
    await expect(page.locator(".section").first()).toContainText("I once");
    await expect(activeSection(page)).toContainText("I once");
    await expect(page.locator(".ProseMirror")).toBeFocused();
    await page.keyboard.type("X");
    const sections = await handBack(page);
    expect(sections.map((lines) => lines[0]?.split(" ")[0])).toEqual([
      "I",
      "[G]Amazing",
      "'Twas",
    ]);
    expect(sections[0]?.[1]).toBe("WasX [Em]blind, but [D]now I [G]see");
  });

  test("undoes a move in one step, with the section active", async ({
    page,
  }) => {
    await splitAfterMe(page);
    await place(page, "Was", 0);
    await press(page, moveButton(page, "down"));
    await expect(page.locator(".section").last()).toContainText("I once");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator(".section").nth(1)).toContainText("I once");
    await expect(activeSection(page)).toContainText("I once");
  });

  test("keeps the move button in place to press again", async ({ page }) => {
    await splitAfterMe(page);
    await place(page, "'Twas", 0);
    // Room to scroll both ways.
    await page.evaluate(() => {
      const main = document.querySelector("main");
      if (main) main.style.padding = "1500px 0";
    });
    await moveButton(page, "up").scrollIntoViewIfNeeded();
    await nextLayout(page);
    const up = await box(moveButton(page, "up"));
    const x = up.x + up.width / 2;
    const y = up.y + up.height / 2;
    const touch = await isTouch(page);
    const pressAgain = () =>
      touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    await pressAgain();
    await expect(page.locator(".section").nth(1)).toContainText("'Twas");
    await nextLayout(page);
    expect(Math.abs((await box(moveButton(page, "up"))).y - up.y)).toBeLessThan(
      1,
    );
    await pressAgain();
    await expect(page.locator(".section").first()).toContainText("'Twas");
    // The caret stays in view, above the toolbar.
    const caret = await caretLineBox(page);
    expect(caret.y).toBeGreaterThanOrEqual(0);
    if (touch) {
      expect(caret.y + caret.height).toBeLessThanOrEqual(
        (await box(toolbar(page))).y,
      );
    }
  });

  test("adds a chord on a letter, in one undo step, keeping the caret", async ({
    page,
  }) => {
    await place(page, "wretch", 1);
    await press(page, addChordButton(page));
    await chordInput(page).fill("Am");
    await page.keyboard.press("Enter");
    const r = await charBox(page, "wretch", 1);
    const am = await box(label(page, "Am"));
    expect(Math.abs(am.x - r.left)).toBeLessThan(2);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator(".chord-label", { hasText: "Am" })).toHaveCount(
      0,
    );
    await page.keyboard.type("X");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wXretch like [D]me",
    );
  });

  test("adds a chord after the chords on a letter", async ({ page }) => {
    await place(page, "grace", 0);
    await press(page, addChordButton(page));
    await chordInput(page).fill("C");
    await page.keyboard.press("Enter");
    expect((await firstSection(page))[0]).toBe(
      "[G]Amazing [G7][C]grace, how [C]sweet the [G]sound",
    );
  });

  test("adds a chord at the caret's end of a selection", async ({ page }) => {
    await place(page, "wretch", 0);
    await page.keyboard.press("Shift+ArrowRight");
    await afterSelectionChange(page, () =>
      page.keyboard.press("Shift+ArrowRight"),
    );
    await press(page, addChordButton(page));
    await chordInput(page).fill("Am");
    await page.keyboard.press("Enter");
    expect((await firstSection(page))[1]).toBe(
      "That saved a wr[Am]etch like [D]me",
    );
  });
});

// The text of each section's label row: its label, or "" without one.
function labelRows(page: Page) {
  return page.locator(".section-label-row").allTextContents();
}

function addLabel(page: Page) {
  return activeSection(page).locator(".section-label-add");
}

function labelField(page: Page) {
  return page.getByRole("combobox", { name: "Label" });
}

// The suggestions of the label field or the chord input, whichever is open.
function suggestions(page: Page) {
  return page
    .getByRole("listbox", { name: "Suggestions" })
    .or(page.getByRole("group", { name: "Suggested" }))
    .getByRole("option");
}

// Opens the label field of the section at `index`, which must be active, by
// a click or tap on its label or "Add label".
async function openLabel(page: Page, index: number) {
  await press(
    page,
    page.locator(".section").nth(index).locator(".section-label-row > *"),
  );
  await expect(labelField(page)).toBeFocused();
}

// The labels of the handed-back sheet's sections, null where there is none.
async function handedBackLabels(page: Page) {
  await page.getByRole("button", { name: "Hand back" }).click();
  const json = await page.getByTestId("sheet").textContent();
  const sheet = JSON.parse(json ?? "") as Sheet;
  return sheet.sections.map((section) => section.label ?? null);
}

function activeSection(page: Page) {
  return page.locator(".section.is-active");
}

function toolbar(page: Page) {
  return page.getByRole("toolbar", { name: "Section" });
}

function addChordButton(page: Page) {
  return toolbar(page).getByRole("button", { name: "Add chord" });
}

// The chord input's suggestion of `chord`.
function suggestion(page: Page, chord: string) {
  return suggestions(page).filter({ hasText: exactly(chord) });
}

// The animation the chord input's form runs.
function chordInputAnimation(page: Page) {
  return page.evaluate(() => {
    const form = document.querySelector(".chord-input");
    return form ? getComputedStyle(form).animationName : null;
  });
}

// Presses the chord input's Cancel and says, in the same moment, whether
// the form still shows, whether it is closing, and its animation.
function cancelChordInput(page: Page) {
  return page.evaluate(() => {
    const cancel = [...document.querySelectorAll(".chord-input button")].find(
      (button) => button.textContent === "Cancel",
    );
    if (!(cancel instanceof HTMLElement)) throw new Error("no Cancel");
    cancel.click();
    const form = document.querySelector(".chord-input");
    return {
      shown: form !== null,
      closing: form?.hasAttribute("data-closing") ?? false,
      animation: form ? getComputedStyle(form).animationName : "",
    };
  });
}

// The line under the chord input's field that shows what it reads.
function preview(page: Page) {
  return page.locator(".chord-input-preview");
}

// The chord input's text field. "Add chord" buttons also match "Chord".
function chordInput(page: Page) {
  return page.getByLabel("Chord", { exact: true });
}

function moveButton(page: Page, direction: "up" | "down") {
  return toolbar(page).getByRole("button", {
    name: `Move section ${direction}`,
  });
}

// Whether the page's main pointer is a finger, as on the phone project. The
// toolbar docks then, and also in a narrow window.
function isTouch(page: Page) {
  return page.evaluate(() => matchMedia("(pointer: coarse)").matches);
}

// Puts the caret in front of the letter of `needle` at `offset`: by tap on
// a touch device, by click otherwise.
async function place(page: Page, needle: string, offset: number) {
  if (await isTouch(page)) await tapChar(page, needle, offset);
  else await clickChar(page, "before", needle, offset);
}

// The box of the line with the text caret, chords included.
function caretLineBox(page: Page) {
  return page.evaluate(() => {
    const node = getSelection()?.focusNode;
    const element = node instanceof Element ? node : node?.parentElement;
    const line = element?.closest(".line");
    if (!line) throw new Error("no caret");
    const { x, y, width, height } = line.getBoundingClientRect();
    return { x, y, width, height };
  });
}

// Taps on a touch device, clicks otherwise.
async function press(page: Page, button: Locator) {
  await ((await isTouch(page)) ? button.tap() : button.click());
}

// Splits the seed song's first section after "me", which makes three
// sections: "Amazing grace", "I once was lost" and "'Twas grace".
async function splitAfterMe(page: Page) {
  await clickChar(page, "after", "me", 1);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".section")).toHaveCount(3);
}

function linesOf(page: Page, section: number) {
  return page.locator(".section").nth(section).locator(".line");
}

function isPhone(testInfo: { project: { name: string } }) {
  return testInfo.project.name === "phone";
}

// Matches only this text, so "(C)" doesn't match "C".
function exactly(text: string) {
  return new RegExp(`^${text.replace(/[()[\]]/g, "\\$&")}$`);
}

function label(page: Page, chord: string) {
  return page.locator(".chord-label", { hasText: exactly(chord) }).first();
}

async function box(locator: Locator) {
  await nextLayout(locator.page());
  const found = await locator.boundingBox();
  if (!found) throw new Error("no box");
  return found;
}

interface Point {
  x: number;
  y: number;
}

// Presses on a chord label, with the mouse or by touch, moves it far enough
// to start dragging, and returns a way to move it and let go. The label
// keeps its offset to the pointer, which is larger once a touch lifts it.
async function startDrag(page: Page, chord: Locator, touch: boolean) {
  const from = await box(chord);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: Point[],
  ) => cdp?.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  let at = { x: from.x + 2, y: from.y + from.height / 2 };
  if (touch) await send("touchStart", [at]);
  else {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
  }
  const moveTo = async (to: Point, steps = [0.25, 0.5, 0.75, 1]) => {
    for (const t of steps) {
      const point = {
        x: at.x + (to.x - at.x) * t,
        y: at.y + (to.y - at.y) * t,
      };
      if (touch) await send("touchMove", [point]);
      else await page.mouse.move(point.x, point.y);
    }
    at = to;
  };
  // One move starts the drag, then the pointer holds still while a lifted
  // label slides up.
  await moveTo({ x: at.x + 8, y: at.y }, [1]);
  await chord.evaluate((label) =>
    Promise.all(label.getAnimations().map((animation) => animation.finished)),
  );
  const lifted = await chord.boundingBox();
  if (!lifted) throw new Error("no box");
  const grip = { x: at.x - lifted.x, y: at.y - lifted.y };
  return {
    height: from.height,
    // The pointer, for tests that check where it is.
    pointer: () => at,
    moveTo,
    // Moves the pointer so the label's top left corner is at `left`, `top`.
    moveLabelTo: (left: number, top: number) =>
      moveTo({ x: left + grip.x, y: top + grip.y }),
    release: async () => {
      if (touch) await send("touchEnd", []);
      else await page.mouse.up();
    },
  };
}

// How far a touch lifts a dragged label, in pixels.
function liftOf(page: Page) {
  return page
    .locator(".chord-layer")
    .evaluate((layer) =>
      parseFloat(
        getComputedStyle(layer).getPropertyValue("--chord-layer-lift"),
      ),
    );
}

// Pastes plain text, or HTML, at the caret, as the browser does.
async function paste(page: Page, text: string, html?: string) {
  await page.locator(".ProseMirror").evaluate(
    (editor, [text, html]) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      if (html) data.setData("text/html", html);
      editor.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [text, html] as const,
  );
}

// Where the browser draws the caret.
function caretBox(page: Page) {
  return page.evaluate(() => {
    const range = window.getSelection()?.getRangeAt(0);
    const rect = range?.getBoundingClientRect();
    return rect ? { left: rect.left, top: rect.top } : null;
  });
}

// Clicks Hand back and returns the handed-back sheet's sections as lists of
// lines, with chords in brackets before their letter. A held chord is
// written "[(C)]" and an optional one "[<C>]".
async function handBack(page: Page) {
  await page.getByRole("button", { name: "Hand back" }).click();
  const json = await page.getByTestId("sheet").textContent();
  const sheet = JSON.parse(json ?? "") as Sheet;
  return sheet.sections.map((section) =>
    section.lines.map(({ text, chords }) => {
      let result = "";
      let start = 0;
      for (const { at, root, suffix = "", bass, mark } of chords) {
        const name = `${root}${suffix}${bass ? `/${bass}` : ""}`;
        const chord =
          mark === "held"
            ? `(${name})`
            : mark === "optional"
              ? `<${name}>`
              : name;
        result += `${text.slice(start, at)}[${chord}]`;
        start = at;
      }
      return result + text.slice(start);
    }),
  );
}

// The lines of the handed-back sheet's first section.
async function firstSection(page: Page) {
  const [first = []] = await handBack(page);
  return first;
}

async function addChord(
  page: Page,
  needle: string,
  offset: number,
  chord: string,
) {
  await clickChar(page, "before", needle, offset);
  await page.keyboard.press("ControlOrMeta+k");
  await chordInput(page).fill(chord);
  await page.keyboard.press("Enter");
}

// A point just below the letter of `needle` at `offset`, in the band under
// the lyrics.
async function below(
  page: Page,
  needle: string,
  offset: number,
): Promise<[number, number]> {
  const char = await charBox(page, needle, offset);
  return [(char.left + char.right) / 2, char.bottom + 6];
}

// Clicks below a letter and enters a chord in the chord input.
async function addBelow(
  page: Page,
  needle: string,
  offset: number,
  chord: string,
) {
  await page.mouse.click(...(await below(page, needle, offset)));
  await chordInput(page).fill(chord);
  await page.keyboard.press("Enter");
}

// Taps just inside the left edge of the letter of `needle` at `offset`, so
// the caret lands in front of it.
async function tapChar(page: Page, needle: string, offset: number) {
  const box = await charBox(page, needle, offset);
  await afterSelectionChange(page, () =>
    page.touchscreen.tap(box.left + 1, box.y),
  );
}

async function clickLabel(page: Page, chord: string) {
  await page
    .locator(".chord-label", { hasText: exactly(chord) })
    .first()
    .click();
}

async function selectText(page: Page, needle: string) {
  await clickChar(page, "before", needle);
  for (let i = 1; i < needle.length; i++) {
    await page.keyboard.press("Shift+ArrowRight");
  }
  await afterSelectionChange(page, () =>
    page.keyboard.press("Shift+ArrowRight"),
  );
}

function lineHeight(page: Page, nth: number) {
  return page
    .locator(".line")
    .nth(nth)
    .evaluate((line) => line.getBoundingClientRect().height);
}

// Clicks just inside the left or right edge of the first letter of `needle`
// (at `offset`).
async function clickChar(
  page: Page,
  side: "before" | "after",
  needle: string,
  offset = 0,
) {
  const box = await charBox(page, needle, offset);
  const x = side === "before" ? box.left + 1 : box.right - 1;
  await afterSelectionChange(page, () => page.mouse.click(x, box.y));
}

// ProseMirror reads a new selection from a "selectionchange" event, which
// arrives a moment after a click or key press. People never type that fast,
// so tests wait for it.
async function afterSelectionChange(page: Page, action: () => Promise<void>) {
  await page.evaluate(() => {
    const target = window as unknown as Record<string, unknown>;
    target.selectionChanged = new Promise<void>((resolve) => {
      const done = () => setTimeout(resolve, 20);
      document.addEventListener("selectionchange", done, { once: true });
      setTimeout(resolve, 300);
    });
  });
  await action();
  await page.evaluate(
    () => (window as unknown as Record<string, unknown>).selectionChanged,
  );
}

// Waits until the browser has drawn the latest change.
async function nextLayout(page: Page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

async function charBox(page: Page, needle: string, offset: number) {
  await nextLayout(page);
  const box = await page.evaluate(
    ([needle, offset]) => {
      for (const line of document.querySelectorAll(".ProseMirror .line")) {
        const chars: [Text, number][] = [];
        let text = "";
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const textNode = node as Text;
          for (let i = 0; i < textNode.length; i++) chars.push([textNode, i]);
          text += textNode.data;
        }
        const found = text.indexOf(needle);
        if (found < 0) continue;
        const char = chars[found + offset];
        if (!char) break;
        const range = document.createRange();
        range.setStart(char[0], char[1]);
        range.setEnd(char[0], char[1] + 1);
        const rect = range.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          y: rect.top + rect.height / 2,
        };
      }
      return null;
    },
    [needle, offset] as const,
  );
  if (!box) throw new Error(`"${needle}" not found`);
  return box;
}

// Chords whose label doesn't start at their letter, or isn't above it. Only
// the first chord on a letter is checked; the others sit next to it.
function misplacedChords(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const letters = document.querySelectorAll<HTMLElement>(
      ".ProseMirror span.chorded",
    );
    for (const letter of letters) {
      const [id] = (letter.dataset.chordIds ?? "").split(" ");
      const label = document.querySelector(`[data-chord-id="${id ?? ""}"]`);
      if (!label) {
        problems.push(`no label over "${letter.textContent}"`);
        continue;
      }
      const box = letter.getBoundingClientRect();
      const labelBox = label.getBoundingClientRect();
      if (
        Math.abs(labelBox.left - box.left) > 1 ||
        labelBox.bottom > box.top + 4
      ) {
        problems.push(`${label.textContent} over "${letter.textContent}"`);
      }
    }
    return problems;
  });
}

function overlappingChords(page: Page) {
  return page.evaluate(() => {
    const labels = [...document.querySelectorAll(".chord-layer .chord-label")];
    const boxes = labels.map((label) => ({
      name: label.textContent,
      box: label.getBoundingClientRect(),
    }));
    const problems: string[] = [];
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const sameRow = Math.abs(a.box.top - b.box.top) < 2;
        if (sameRow && a.box.right > b.box.left && b.box.right > a.box.left) {
          problems.push(`${a.name} and ${b.name}`);
        }
      }
    }
    return problems;
  });
}
