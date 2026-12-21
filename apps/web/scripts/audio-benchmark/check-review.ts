// Against a running local review page. Use its player, but never read or save
// any of the reviewer's sheets.
import { chromium, expect } from "@playwright/test";
import type { Comparison, Reference } from "../../harness/audio-model";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  let ref: Reference = {
    id: "abcdefghijkl",
    set: "tuning",
    reviewed: false,
    omit: [],
    unsure: [],
    sheet: {
      format: "chordsheet",
      version: 1,
      key: { tonic: "C", minor: false },
      sections: [
        { lines: [{ text: "A little tune", chords: [{ root: "G", at: 0 }] }] },
      ],
    },
  };
  await page.route("**/private/songs", async (route) =>
    route.fulfill({ json: [{ ref }] }),
  );
  await page.route("**/private/0/save", async (route) => {
    ref = route.request().postDataJSON() as Reference;
    await route.fulfill({ body: "Saved" });
  });
  let generations = 0;
  await page.route("**/private/0/cues", async (route) => {
    if (route.request().method() === "POST") generations++;
    await route.fulfill({
      json:
        route.request().method() === "POST"
          ? { 0: [2 * generations, 2 * generations + 1] }
          : {},
    });
  });
  await page.goto(process.argv[2] ?? "http://127.0.0.1:4180/review.html");
  await page.getByText("Time lines on Modal", { exact: false }).click();
  const player = page.locator("audio");
  for (const rate of ["1", "0.75"]) {
    await page.getByLabel("Speed").selectOption(rate);
    await page.getByLabel("Play line 1").click();
    await expect
      .poll(() =>
        player.evaluate((a) => [
          (a as HTMLAudioElement).paused,
          (a as HTMLAudioElement).playbackRate,
        ]),
      )
      .toEqual([false, Number(rate)]);
    await player.evaluate((a) => {
      (a as HTMLAudioElement).pause();
    });
  }
  await expect(
    page.locator("[data-likelihood], .chord-alternatives"),
  ).toHaveCount(0);
  const label = page.locator(".chord-label").first();
  await page.locator(".ProseMirror .line").first().click();
  await label.click();
  await page.locator(".chord-input input").fill("G7");
  await page.keyboard.press("Enter");
  await expect(label).toHaveText("G7");
  const target = await page
    .locator(".ProseMirror .line")
    .first()
    .evaluate((line) => {
      const node = line.lastChild;
      if (!node?.textContent) throw new Error("Missing words");
      const range = document.createRange();
      range.setStart(node, node.textContent.indexOf("tune"));
      range.setEnd(node, node.textContent.indexOf("tune") + 1);
      const { left, top } = range.getBoundingClientRect();
      return { left, top };
    });
  const from = await label.boundingBox();
  if (!from) throw new Error("Missing chord");
  const y = from.y + from.height / 2;
  await page.mouse.move(from.x + 2, y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, y);
  await label.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const lifted = await label.boundingBox();
  if (!lifted) throw new Error("Missing dragged chord");
  await page.mouse.move(
    target.left + from.x + 10 - lifted.x,
    target.top - from.height + y - lifted.y,
    { steps: 4 },
  );
  await page.mouse.up();
  await page.getByText("Copy section").click();
  await expect(page.getByLabel("Play line 1")).toHaveCount(0);
  await page.getByText("Add intro").click();
  await page.getByLabel("Unsure").first().check();
  await page.getByLabel("Omit").last().check();
  await page.getByText("Save draft").click();
  await expect(page.getByRole("status")).toHaveText("Draft saved");
  await page.getByText("Time lines on Modal", { exact: false }).click();
  await page.getByLabel("Play line 2").click();
  expect(
    await player.evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeGreaterThanOrEqual(3.5);
  expect(ref.sheet.sections).toHaveLength(3);
  expect(ref.sheet.sections[2]?.lines[0]?.chords).toEqual([
    { root: "G", suffix: "7", at: 9 },
  ]);
  await page.reload();
  await expect(page.getByLabel("Unsure").first()).toBeChecked();
  await expect(page.getByLabel("Omit").last()).toBeChecked();
  await expect(page.locator(".chord-label")).toHaveCount(3);
  await page.getByLabel("Unsure").last().check();
  await page.getByText("Copy chords only").nth(1).click();
  await page.getByText("Save draft").click();
  await expect(page.getByRole("status")).toHaveText("Draft saved");
  expect(ref.sheet.sections[2]).toEqual({
    lines: [{ text: "", chords: [{ root: "G", suffix: "7", at: 0 }] }],
  });
  expect(ref.sheet.sections[1]?.lines[0]?.text).toBe("A little tune");
  expect(ref.unsure).toEqual([0, 3]);
  expect(ref.omit).toEqual([3]);
  await page.reload();
  await expect(page.locator(".chord-label")).toHaveText([
    "C",
    "G7",
    "G7",
    "G7",
  ]);
  await expect(page.getByLabel("Unsure").nth(2)).not.toBeChecked();
  await expect(page.getByLabel("Unsure").last()).toBeChecked();
  await expect(page.getByLabel("Omit").last()).toBeChecked();

  const line = ref.sheet.sections[1]?.lines[0];
  if (!line) throw new Error("Missing sung line");
  const comparison: Comparison = {
    words: [line.text, line.text],
    cues: { 0: [4, 6], 1: [10, 12] },
    passages: [0, 1].map((index) => ({
      sung: true,
      index,
      original: line,
      detailOnly: !index,
      imported: {
        text: line.text,
        chords: [{ root: index ? "A" : "G", at: 9 }],
      },
      cue: index ? [10, 12] : [4, 6],
    })),
  };
  await page.route("**/private/songs", async (route) =>
    route.fulfill({ json: [{ ref, comparison }] }),
  );
  await page.reload();
  await expect(page.getByText("Second review")).toBeVisible();
  await expect(
    page.getByText("Time lines on Modal", { exact: false }),
  ).toHaveCount(0);
  const readings = page.locator(".readings b");
  await expect(readings).toHaveText(["G7"]);
  await page.getByText("Reveal import").click();
  await expect(readings).toHaveText(["G7", "G"]);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(readings).toHaveText(["G7"]);
  await page.getByText("Replay with context").click();
  await expect
    .poll(() => player.evaluate((a) => (a as HTMLAudioElement).currentTime))
    .toBeGreaterThanOrEqual(8);
  expect(
    await player.evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeLessThan(9);
  await page.getByText("Reveal import").click();
  await expect(readings).toHaveText(["G7", "A"]);
  await page.setViewportSize({ width: 390, height: 844 });
  const timeline = page.getByRole("slider", { name: "Song position" });
  await expect(timeline).toBeVisible();
  const track = await timeline.boundingBox();
  if (!track) throw new Error("Missing mobile timeline");
  expect(track.width).toBeGreaterThan(350);
  await timeline.click({
    position: { x: track.width * 0.75, y: track.height / 2 },
  });
  const jumped = await player.evaluate(
    (a) => (a as HTMLAudioElement).currentTime,
  );
  expect(jumped).toBeGreaterThan(14);
  await expect
    .poll(() => player.evaluate((a) => (a as HTMLAudioElement).currentTime))
    .toBeGreaterThan(jumped + 0.3);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const paused = await player.evaluate(
    (a) => (a as HTMLAudioElement).currentTime,
  );
  await page.getByLabel("Back 5 seconds").click();
  expect(
    await player.evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeCloseTo(paused - 5, 1);
  await page.getByLabel("Forward 5 seconds").click();
  expect(
    await player.evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeCloseTo(paused, 1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(player).toBeVisible();
  await expect(timeline).toBeHidden();
  await page.getByLabel("Include bass").uncheck();
  await expect(page.getByLabel("Disagreement").locator("option")).toHaveCount(
    1,
  );
  await expect(readings).toHaveText(["G7"]);
  await page.getByLabel("Unsure about passage").uncheck();
  const row = page.locator(".ProseMirror .line").last();
  await expect
    .poll(() => row.evaluate((el) => getComputedStyle(el).boxShadow))
    .not.toBe("none");
  await row.click();
  await page.locator(".chord-label").last().click();
  await page.locator(".chord-input input").fill("Am");
  await page.keyboard.press("Enter");
  await page.getByText("Mark reviewed").click();
  await expect(page.getByRole("status")).toHaveText("Reviewed");
  await page.reload();
  await expect(page.locator(".chord-label").last()).toHaveText("Am");
  await expect(readings).toHaveText(["G7"]);
  expect(ref.unsure).toEqual([0]);
  expect(ref.omit).toEqual([3]);
  expect(generations).toBe(2);

  // Neither reading includes an intro. It must still be possible to add one.
  ref.sheet.sections.shift();
  ref.unsure = [0];
  ref.omit = [2];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByText("Add intro").click();
  await expect(page.locator(".chord-label")).toHaveCount(4);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByText("Save draft").click();
  await expect(page.getByRole("status")).toHaveText("Draft saved");
  await page.reload();
  await expect(page.locator(".chord-label").first()).toHaveText("C");
  await expect(page.getByLabel("Play line 2")).toBeVisible();
  expect(ref.sheet.sections[0]?.lines[0]?.text).toBe("");
  expect(ref.unsure).toEqual([1]);
  expect(ref.omit).toEqual([3]);
} finally {
  await browser.close();
}
