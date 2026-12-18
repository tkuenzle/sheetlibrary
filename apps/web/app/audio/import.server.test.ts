import { describe, expect, it, vi } from "vitest";
import fixture from "../../../../services/audio-import/answer.json?raw";
import { readRecording, type RecordingAnswer } from "./answer.server";
import { handleAudioImport } from "./import.server";
import { audioService, type AudioService } from "./service.server";

const origin = "https://sheetlibrary.com";
const result = JSON.parse(fixture) as RecordingAnswer;

describe("recording answer", () => {
  it("keeps punctuation and the set key, shortening long tags without splitting a letter", () => {
    const answer = readRecording(
      { ...result, title: "x".repeat(99) + "🎵", artist: "y".repeat(101) },
      0.5,
    );
    expect(answer.title).toBe("x".repeat(99));
    expect(answer.artist).toBe("y".repeat(100));
    expect(answer.content.key).toEqual({ tonic: "Bb", minor: false });
    expect(answer.content.sections).toEqual([
      {
        label: "Verse 1",
        lines: [
          {
            text: "Amazing (me) [C] {yes}",
            chords: [
              {
                at: 0,
                root: "Bb",
                likelihood: 0.4,
                alternatives: [
                  { root: "G", suffix: "m", likelihood: 0.45 },
                  { root: "Eb", likelihood: 0.08 },
                ],
              },
              { at: 1, root: "F" },
            ],
          },
        ],
      },
    ]);
  });
  it("rejects missing, shifted and surplus guesses", () => {
    for (const guesses of [
      result.guesses.slice(1),
      [...result.guesses].reverse(),
      result.guesses.concat(result.guesses),
    ]) {
      expect(() => readRecording({ ...result, guesses }, 0.5)).toThrow();
    }
  });
});

function upload() {
  const form = new FormData();
  form.set("audio", new File(["audio"], "song.mp3"));
  form.set("lyrics", "Sing");
  return form;
}

function send(
  service: AudioService,
  body: FormData,
  operation?: string,
  user: string | null = "owner",
  headers = {},
) {
  const request = new Request(origin, {
    method: "POST",
    headers: { Origin: origin, ...headers },
    body,
  });
  return handleAudioImport(
    request,
    origin,
    user,
    operation,
    "secret",
    0.5,
    service,
  );
}

describe("recording jobs", () => {
  it("uses manual redirects on Workers and rejects a redirect from Modal", async () => {
    vi.stubEnv("DEV", false);
    const post = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.redirect("https://elsewhere.test/", 307));
    vi.stubGlobal("fetch", post);
    try {
      const url = "https://recordings.example.com/";
      const service = audioService({
        AUDIO_URL: url,
        AUDIO_PROXY_KEY: "key",
        AUDIO_PROXY_SECRET: "secret",
      });
      expect((await send(service, upload())).status).toBe(502);
      expect(post).toHaveBeenCalledExactlyOnceWith(
        url,
        expect.objectContaining({
          method: "POST",
          redirect: "manual",
          headers: { "Modal-Key": "key", "Modal-Secret": "secret" },
        }),
      );
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("checks session, origin, size, file count and lyrics before contacting Modal", async () => {
    const service = vi.fn<AudioService>();
    expect((await send(service, upload(), undefined, null)).status).toBe(401);
    expect(
      (
        await send(service, upload(), undefined, "owner", {
          Origin: "https://elsewhere.test",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await send(service, upload(), undefined, "owner", {
          "Content-Length": "27000000",
        })
      ).status,
    ).toBe(413);
    const form = upload();
    form.set("lyrics", " ");
    expect((await send(service, form)).status).toBe(400);
    form.set("lyrics", "Sing");
    form.append("audio", new File(["more"], "more.mp3"));
    expect((await send(service, form)).status).toBe(400);
    expect(service).not.toHaveBeenCalled();
  });
  it("only the person who started the job can check or cancel it", async () => {
    const service = vi
      .fn<AudioService>()
      .mockResolvedValueOnce({ id: "fc-123" })
      .mockResolvedValueOnce({ step: "lyrics" })
      .mockResolvedValueOnce({ answer: result })
      .mockResolvedValueOnce({ cancelled: true });
    const { token } = await (
      await send(service, upload())
    ).json<{ token: string }>();
    const form = new FormData();
    for (const operation of ["status", "cancel"]) {
      form.set("token", token);
      expect(
        (await send(service, form, operation, "someone else")).status,
      ).toBe(403);
      form.set("token", token.replace("123", "124"));
      expect((await send(service, form, operation)).status).toBe(403);
    }
    expect(service).toHaveBeenCalledTimes(1);
    form.set("token", token);
    expect(await (await send(service, form, "status")).json()).toEqual({
      step: "lyrics",
    });
    expect(await (await send(service, form, "status")).json()).toEqual({
      answer: readRecording(result, 0.5),
    });
    expect((await send(service, form, "cancel")).ok).toBe(true);
    expect(service).toHaveBeenLastCalledWith({
      action: "cancel",
      id: "fc-123",
    });
  });
});
