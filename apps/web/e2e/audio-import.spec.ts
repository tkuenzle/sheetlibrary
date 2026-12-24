import type { Page } from "@playwright/test";
import { createSheet, expect, test } from "./fixtures";

test.use({ signedIn: true });

const start = "**/api/audio-import";
const status = `${start}/status`;
const lyrics = "Amazing (grace)\nHow sweet\n\n[Chorus]\nSing again";

async function open(page: Page, name = "song.mp3") {
  await createSheet(page, { title: "Already here" });
  await page.goto("/sheets");
  await page.getByRole("button", { name: "New sheet" }).click();
  await page.getByRole("menuitem", { name: "From a recording…" }).click();
  const dialog = page.getByRole("dialog", { name: "Import from a recording" });
  const submit = dialog.getByRole("button", { name: "Import", exact: true });
  await expect(submit).toBeDisabled();
  await dialog.locator("input[type=file]").setInputFiles({
    name,
    mimeType: "audio/mpeg",
    buffer: Buffer.from("fake recording"),
  });
  await expect(submit).toBeDisabled();
  await expect(dialog.getByLabel("Lyrics")).toHaveAccessibleDescription(
    "Leave a blank line between sections, so missing repeats can be added",
  );
  await dialog.getByLabel("Lyrics").fill(lyrics);
  await submit.click();
  return { dialog, submit };
}

test("a missed poll resumes the same recording, then saves the set key and alternatives", async ({
  page,
}) => {
  let uploads = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/audio-import")) uploads++;
  });
  await page.route(status, (route) => route.abort(), { times: 1 });
  const { dialog } = await open(page);
  await expect(dialog.getByText("Separating the vocals…")).toBeVisible();
  for (const step of [
    "Matching the lyrics…",
    "Finding the beat…",
    "Finding the chords…",
    "Placing the chords…",
  ]) {
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(dialog.getByText(step)).toBeVisible();
  }
  await expect(dialog.getByText(/^\d+:\d\d$/)).toBeVisible();
  await expect(page).toHaveURL(/\/sheets\/[\w-]+\/edit$/);
  expect(uploads).toBe(1);
  await expect(
    page.getByRole("heading", { name: "Amazing Grace" }),
  ).toBeVisible();
  await expect(page.getByText("Choir", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Key G", exact: true }),
  ).toBeVisible();
  const lines = page.locator(".ProseMirror .line");
  await expect(lines).toHaveCount(3);
  await expect(lines.first()).toContainText("Amazing (grace)");
  await expect(page.getByText("Chorus", { exact: true })).toBeVisible();
  await lines.first().click();
  const tinted = page.locator(".chord-label.has-alternatives");
  await tinted.click();
  await page.getByRole("option", { name: "Em, 45%" }).click();
  await expect(tinted).toHaveText("Em, other chords likely");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(tinted).toHaveText("Em, other chords likely");
  await expect(
    page.getByRole("button", { name: "Key G", exact: true }),
  ).toBeVisible();
});

test("retries with both inputs and selects Untitled without a title tag", async ({
  page,
}) => {
  await page.route(
    status,
    (route) => route.fulfill({ status: 422, json: { error: "failed" } }),
    { times: 1 },
  );
  const { dialog, submit } = await open(page, "untitled.mp3");
  await expect(dialog.getByText(/couldn’t be imported/)).toBeVisible();
  await expect(dialog.getByLabel("Lyrics")).toHaveValue(lyrics);
  await expect(dialog.getByText("untitled.mp3")).toBeVisible();
  await submit.click();
  await expect(page).toHaveURL(/\/sheets\/[\w-]+\/edit/, { timeout: 15000 });
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toHaveValue("Untitled");
  await expect(title).toBeFocused();
  expect(
    await title.evaluate((field: HTMLInputElement) => [
      field.selectionStart,
      field.selectionEnd,
    ]),
  ).toEqual([0, 8]);
});

test("closing while waiting for the result cancels the handle and ignores late answers", async ({
  page,
}) => {
  let creates = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith("/api/sheets")) creates++;
  });
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let waiting!: () => void;
  const arrived = new Promise<void>((resolve) => (waiting = resolve));
  await page.route(status, async (route) => {
    waiting();
    await released;
    await route.fulfill({
      json: {
        answer: {
          content: { format: "chordsheet", version: 1, sections: [] },
        },
      },
    });
  });
  const { dialog } = await open(page);
  const before = creates;
  await arrived;
  const cancelled = page.waitForResponse("**/api/audio-import/cancel");
  await page.keyboard.press("Escape");
  release();
  expect((await cancelled).ok()).toBe(true);
  await expect(dialog).toBeHidden();
  expect(creates).toBe(before);
  await expect(page).toHaveURL("/sheets");
});
