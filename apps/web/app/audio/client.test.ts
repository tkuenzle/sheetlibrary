import { afterEach, describe, expect, it, vi } from "vitest";
import { readAudio } from "./client";

function start() {
  const request = {
    upload: {} as {
      onprogress?: (event: ProgressEvent) => void;
      onload?: () => void;
    },
    open: vi.fn(),
    send: vi.fn(),
    response: { token: "late-token" },
    onload: vi.fn(),
    onabort: vi.fn(),
    abort: vi.fn(() => {
      request.onabort();
    }),
  };
  vi.stubGlobal("XMLHttpRequest", function () {
    return request;
  });
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(Response.json({ cancelled: true }));
  vi.stubGlobal("fetch", fetch);
  const controller = new AbortController();
  const show = vi.fn();
  const result = readAudio(
    new File(["audio"], "song.mp3"),
    "Sing",
    controller.signal,
    show,
  );
  return { request, controller, show, result, fetch };
}

describe("stopping a recording import", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows upload progress and aborts an unfinished upload", async () => {
    const { request, controller, show, result, fetch } = start();
    request.upload.onprogress?.({
      lengthComputable: true,
      loaded: 6,
      total: 10,
    } as ProgressEvent);
    expect(show).toHaveBeenCalledWith({ percent: 60 });
    controller.abort();
    await expect(result).rejects.toThrow();
    expect(request.abort).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("waits for a late token after upload, then cancels without polling", async () => {
    const { request, controller, result, fetch } = start();
    request.upload.onload?.();
    controller.abort();
    expect(request.abort).not.toHaveBeenCalled();
    request.onload();
    await expect(result).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/audio-import/cancel");
    expect((fetch.mock.calls[0]?.[1]?.body as FormData).get("token")).toBe(
      "late-token",
    );
  });
});
