import { PHOTO_ANSWER_PROMPT } from "chordsheet";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { gptPhotoModel } from "./gpt-photo-model.server";
import { handlePhotoImport } from "./photo-import.server";

// Workers have Uint8Array.prototype.toBase64; Node 24 doesn't yet.
beforeAll(() => {
  if ("toBase64" in Uint8Array.prototype) return;
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    value(this: Uint8Array) {
      return btoa(String.fromCharCode(...this));
    },
  });
});

const gatewayURL = "https://gateway.ai.cloudflare.com/v1/account/sheetlibrary";

function model() {
  return gptPhotoModel({
    apiKey: "test-key",
    gatewayURL,
    gatewayToken: "gateway-token",
  });
}

function photo(bytes: number[], type = "image/jpeg") {
  return new File([new Uint8Array(bytes)], "page.jpg", { type });
}

type Part =
  | { type: "output_text"; text: string; annotations: [] }
  | { type: "refusal"; refusal: string };

// A streamed answer, as the Responses API sends it: the response created,
// then finished with its output.
function streamed({
  parts = [{ type: "output_text", text: "{title: Song}", annotations: [] }],
  status = "completed",
  incompleteReason,
  model = "gpt-6.2-sol",
}: {
  parts?: Part[];
  status?: "completed" | "incomplete";
  incompleteReason?: string;
  model?: string;
} = {}) {
  const base = {
    id: "resp_test",
    object: "response",
    created_at: 0,
    model,
    output: [],
    status: "in_progress",
  };
  const finished = {
    ...base,
    status,
    incomplete_details: incompleteReason ? { reason: incompleteReason } : null,
    output: [
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        status: status === "completed" ? "completed" : "incomplete",
        content: parts,
      },
    ],
    usage: {
      input_tokens: 10,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: 5,
      output_tokens_details: { reasoning_tokens: 3 },
      total_tokens: 15,
    },
  };
  const events = [
    { type: "response.created", sequence_number: 0, response: base },
    {
      type:
        status === "completed" ? "response.completed" : "response.incomplete",
      sequence_number: 1,
      response: finished,
    },
  ];
  const body = events
    .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join("");
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream" },
  });
}

function stubFetch(
  answer: (url: string, init: RequestInit) => Promise<Response>,
) {
  const fetch = vi.fn(answer);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("GPT photo model", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the photos in page order to the gateway", async () => {
    const fetch = stubFetch(() => Promise.resolve(streamed()));
    const reading = await model()(
      [photo([1, 2, 3]), photo([4, 5], "image/png")],
      new AbortController().signal,
    );
    expect(reading.text).toBe("{title: Song}");

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${gatewayURL}/openai/responses`);
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer test-key");
    expect(headers.get("cf-aig-authorization")).toBe("Bearer gateway-token");
    expect(JSON.parse(init?.body as string)).toEqual({
      model: "gpt-6.2-sol",
      instructions: PHOTO_ANSWER_PROMPT,
      reasoning: { effort: "medium" },
      max_output_tokens: 64000,
      store: false,
      prompt_cache_options: { mode: "explicit" },
      stream: true,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Page 1" },
            {
              type: "input_image",
              detail: "original",
              image_url: "data:image/jpeg;base64,AQID",
            },
            { type: "input_text", text: "Page 2" },
            {
              type: "input_image",
              detail: "original",
              image_url: "data:image/png;base64,BAU=",
            },
          ],
        },
      ],
    });
  });

  it("fails on a refusal", async () => {
    stubFetch(() =>
      Promise.resolve(
        streamed({ parts: [{ type: "refusal", refusal: "I can't help" }] }),
      ),
    );
    await expect(
      model()([photo([1])], new AbortController().signal),
    ).rejects.toThrow("The model stopped with refusal");
  });

  it("fails when the answer is cut off", async () => {
    stubFetch(() =>
      Promise.resolve(
        streamed({
          status: "incomplete",
          incompleteReason: "max_output_tokens",
          parts: [{ type: "output_text", text: "{title: So", annotations: [] }],
        }),
      ),
    );
    await expect(
      model()([photo([1])], new AbortController().signal),
    ).rejects.toThrow("The model stopped with max_output_tokens");
  });

  it("fails photo import on a refusal, without calling another model", async () => {
    const fetch = stubFetch(() =>
      Promise.resolve(
        streamed({ parts: [{ type: "refusal", refusal: "I can't help" }] }),
      ),
    );
    const form = new FormData();
    form.append("photo", photo([1]));
    const request = new Request("https://sheetlibrary.test/api/photo-import", {
      method: "POST",
      headers: { Origin: "https://sheetlibrary.test" },
      body: form,
    });
    await expect(handlePhotoImport(request, "user", model())).rejects.toThrow(
      "The model stopped with refusal",
    );
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops the call when the signal aborts", async () => {
    // Answers only when the call is stopped.
    const fetch = stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    const controller = new AbortController();
    const answer = model()([photo([1])], controller.signal);
    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledOnce();
    });
    controller.abort();
    await expect(answer).rejects.toThrow(/abort/i);
    expect(fetch.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("gives the model that answered, its tokens and their cost", async () => {
    stubFetch(() => Promise.resolve(streamed()));
    const reading = await model()([photo([1])], new AbortController().signal);
    // 10 input tokens at $2 and 5 output tokens at $10 per million.
    expect(reading).toEqual({
      text: "{title: Song}",
      model: "gpt-6.2-sol",
      inputTokens: 10,
      outputTokens: 5,
      dollars: (10 * 2 + 5 * 10) / 1_000_000,
    });
  });

  it("prices a dated snapshot as its model", async () => {
    stubFetch(() =>
      Promise.resolve(streamed({ model: "gpt-6.2-sol-2026-11-20" })),
    );
    const reading = await model()([photo([1])], new AbortController().signal);
    expect(reading.model).toBe("gpt-6.2-sol-2026-11-20");
    expect(reading.dollars).toBe((10 * 2 + 5 * 10) / 1_000_000);
  });

  it("gives no cost for a model without a known price", async () => {
    stubFetch(() => Promise.resolve(streamed({ model: "gpt-other" })));
    const reading = await model()([photo([1])], new AbortController().signal);
    expect(reading.model).toBe("gpt-other");
    expect(reading.dollars).toBeNull();
  });
});
