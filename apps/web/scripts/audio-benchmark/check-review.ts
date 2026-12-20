// Against a running local review page. Use its player, but never read or save
// any of the reviewer's sheets.
import { chromium, expect } from "@playwright/test";
import type { Reference } from "../../harness/audio-model";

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
    route.fulfill({ json: [ref] }),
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
} finally {
  await browser.close();
}
