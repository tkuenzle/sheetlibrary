import { describe, expect, it, vi } from "vitest";

import { seedSong } from "../editor/seed-song";
import { handleBenchmarkPhotoImport } from "./benchmark-photo-import.server";
import { fakePhotoModel } from "./fake-photo-model.server";
import { handlePhotoImport } from "./photo-import.server";
import type { PhotoModel } from "./photo-model.server";

const url = "https://sheetlibrary.com/api/benchmark/photo-import";
const key = "a-benchmark-key";

function page(name: string) {
  return new File([name], `${name}.jpg`, { type: "image/jpeg" });
}

function request(
  photos: File[],
  {
    headers = { Authorization: `Bearer ${key}` },
    signal,
  }: { headers?: Record<string, string>; signal?: AbortSignal } = {},
) {
  const body = new FormData();
  for (const photo of photos) body.append("photo", photo);
  return new Request(url, {
    method: "POST",
    headers,
    body,
    ...(signal ? { signal } : {}),
  });
}

function spyModel() {
  return vi.fn<PhotoModel>(fakePhotoModel());
}

describe("benchmark photo import API", () => {
  // Scenario "A song read for the benchmark".
  it("answers with the sheet and what the reading cost", async () => {
    const response = await handleBenchmarkPhotoImport(
      request([page("one")]),
      key,
      fakePhotoModel(),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      title: "Amazing Grace",
      content: seedSong,
      usage: { model: "fake", inputTokens: 0, outputTokens: 0, dollars: 0 },
    });
  });

  it("gives the sheet that /api/photo-import gives, without the model's text", async () => {
    const model: PhotoModel = () =>
      Promise.resolve({
        text: "{title: Song}\n{artist: Band}\n{comment: Model's note}\n[C]La",
        model: "claude-opus-5-5",
        inputTokens: 1000,
        outputTokens: 500,
        dollars: 0.014,
      });
    const benchmark = await handleBenchmarkPhotoImport(
      request([page("one")]),
      key,
      model,
    );
    const { usage, ...sheet } = await benchmark.json<{ usage: unknown }>();
    const form = new FormData();
    form.append("photo", page("one"));
    const app = await handlePhotoImport(
      new Request("https://sheetlibrary.com/api/photo-import", {
        method: "POST",
        headers: { Origin: "https://sheetlibrary.com" },
        body: form,
      }),
      "ana",
      model,
    );
    expect(sheet).toEqual(await app.json());
    expect(usage).toEqual({
      model: "claude-opus-5-5",
      inputTokens: 1000,
      outputTokens: 500,
      dollars: 0.014,
    });
    expect(JSON.stringify(sheet)).not.toContain("Model's note");
  });

  // Scenario "Signed in, but no key".
  it("refuses a signed-in browser without the key, before reading it", async () => {
    const model = spyModel();
    const unread = request([page("one")], {
      headers: {
        Cookie: "__Secure-better-auth.session_token=a-session",
        Origin: "https://sheetlibrary.com",
      },
    });
    const response = await handleBenchmarkPhotoImport(unread, key, model);
    expect(response.status).toBe(401);
    expect(unread.bodyUsed).toBe(false);
    expect(model).not.toHaveBeenCalled();
  });

  it("refuses a wrong key", async () => {
    const model = spyModel();
    for (const authorization of [
      "Bearer a-benchmark-ke",
      "Bearer a-benchmark-key2",
      `Basic ${key}`,
      key,
      "Bearer ",
    ]) {
      const response = await handleBenchmarkPhotoImport(
        request([page("one")], { headers: { Authorization: authorization } }),
        key,
        model,
      );
      expect(response.status).toBe(401);
    }
    expect(model).not.toHaveBeenCalled();
  });

  // Scenario "No key set".
  it("refuses everything when no key is set", async () => {
    const model = spyModel();
    for (const unset of [undefined, ""]) {
      for (const authorization of [`Bearer ${key}`, "Bearer ", ""]) {
        const response = await handleBenchmarkPhotoImport(
          request([page("one")], { headers: { Authorization: authorization } }),
          unset,
          model,
        );
        expect(response.status).toBe(401);
      }
    }
    expect(model).not.toHaveBeenCalled();
  });

  // Scenario "Eleven photos".
  it("refuses more than 10 photos", async () => {
    const model = spyModel();
    const pages = Array.from({ length: 11 }, (_, at) =>
      page(`page-${String(at)}`),
    );
    const response = await handleBenchmarkPhotoImport(
      request(pages),
      key,
      model,
    );
    expect(response.status).toBe(400);
    expect(model).not.toHaveBeenCalled();
  });

  it("refuses other methods", async () => {
    const response = await handleBenchmarkPhotoImport(
      new Request(url),
      key,
      spyModel(),
    );
    expect(response.status).toBe(405);
  });

  it("stops the model when the request goes away", async () => {
    const model = spyModel();
    model.mockImplementation(fakePhotoModel(120));
    const controller = new AbortController();
    const answer = handleBenchmarkPhotoImport(
      request([page("one")], { signal: controller.signal }),
      key,
      model,
    );
    await vi.waitFor(() => {
      expect(model).toHaveBeenCalledOnce();
    });
    controller.abort();
    await expect(answer).rejects.toThrow(/abort/i);
    expect(model.mock.calls[0]?.[1].aborted).toBe(true);
  });
});
