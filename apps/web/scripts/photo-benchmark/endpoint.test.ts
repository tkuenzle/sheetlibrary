import { readPhotoAnswer } from "chordsheet";
import { describe, expect, it, vi } from "vitest";

import {
  checkKey,
  deploymentName,
  EndpointError,
  endpointReader,
  PRODUCTION_URL,
} from "./endpoint";

// "Amazing Grace", in the public domain.
const { content } = readPhotoAnswer("[G]Amazing grace");

const usage = {
  model: "claude-opus-5-5",
  inputTokens: 4000,
  outputTokens: 1500,
  dollars: 0.046,
};

function photo(name: string) {
  return new File([name], `${name}.jpg`, { type: "image/jpeg" });
}

function stub(response: Response) {
  return vi.fn<typeof fetch>(() => Promise.resolve(response));
}

const signal = () => new AbortController().signal;

describe("endpoint reader", () => {
  it("posts the photos in page order with the key", async () => {
    const fetch = stub(
      Response.json({ title: "Amazing Grace", content, usage }),
    );
    const read = endpointReader(
      "https://pr-12-sheetlibrary-preview.example.workers.dev",
      "the-key",
      fetch,
    );
    const reading = await read([photo("one"), photo("two")], signal());

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect((url as URL).href).toBe(
      "https://pr-12-sheetlibrary-preview.example.workers.dev/api/benchmark/photo-import",
    );
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer the-key",
    );
    const photos = (init?.body as FormData).getAll("photo") as File[];
    expect(await Promise.all(photos.map((p) => p.text()))).toEqual([
      "one",
      "two",
    ]);
    expect(reading).toEqual({
      answer: { title: "Amazing Grace", content },
      usage,
    });
  });

  it("fails with the status and message on a refusal", async () => {
    const read = endpointReader(
      PRODUCTION_URL,
      "wrong",
      stub(Response.json({ error: "Not allowed" }, { status: 401 })),
    );
    await expect(read([photo("one")], signal())).rejects.toThrow(
      "401 Not allowed",
    );
  });

  it("fails on a server error without a message", async () => {
    const read = endpointReader(
      PRODUCTION_URL,
      "the-key",
      stub(new Response("Internal error", { status: 500 })),
    );
    await expect(read([photo("one")], signal())).rejects.toThrow(/^500$/);
  });

  it("fails on an invalid sheet", async () => {
    const read = endpointReader(
      PRODUCTION_URL,
      "the-key",
      stub(Response.json({ content: { format: "other" }, usage })),
    );
    await expect(read([photo("one")], signal())).rejects.toThrow(
      "invalid sheet",
    );
  });
});

describe("checking the key", () => {
  it("takes the endpoint's answer to no photos as a right key", async () => {
    const fetch = stub(Response.json({ error: "No photos" }, { status: 400 }));
    await checkKey(PRODUCTION_URL, "the-key", fetch);
    const [, init] = fetch.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer the-key",
    );
    expect((init?.body as FormData).getAll("photo")).toEqual([]);
  });

  it("fails with a 401 for a wrong key", async () => {
    const check = checkKey(
      PRODUCTION_URL,
      "wrong",
      stub(Response.json({ error: "Not allowed" }, { status: 401 })),
    );
    await expect(check).rejects.toThrow(EndpointError);
    await expect(check).rejects.toMatchObject({ status: 401 });
  });
});

describe("deployment name", () => {
  it("names production, a preview, local dev and other hosts", () => {
    expect(deploymentName(PRODUCTION_URL)).toBe("production");
    expect(
      deploymentName("https://pr-197-sheetlibrary-preview.example.workers.dev"),
    ).toBe("pr-197");
    expect(deploymentName("http://localhost:5173")).toBe("local");
    expect(deploymentName("https://staging.example.com/")).toBe(
      "staging.example.com",
    );
  });
});
