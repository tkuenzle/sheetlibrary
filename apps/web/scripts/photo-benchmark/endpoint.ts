// Reads a song's photos through a deployment's benchmark endpoint,
// POST /api/benchmark/photo-import, which reads them as photo import does
// and also says what the reading cost. See openspec/specs/photo-import.
import { checkSheet, type PhotoAnswer } from "chordsheet";

export const PRODUCTION_URL = "https://sheetlibrary.com";

// What the endpoint says about a reading, besides the sheet.
export interface Usage {
  // The model that answered, which may be another model when the first one
  // refuses.
  model: string;
  inputTokens: number;
  outputTokens: number;
  // At list prices, or null when the model's price isn't known.
  dollars: number | null;
}

export interface Reading {
  answer: PhotoAnswer;
  usage: Usage;
}

// Reads one song's photos, in page order.
export type Reader = (photos: File[], signal: AbortSignal) => Promise<Reading>;

// A reader for the deployment at `url`, with its benchmark key. A refused or
// failed request throws, with the status and the endpoint's message.
export function endpointReader(
  url: string,
  key: string,
  fetchImpl: typeof fetch = fetch,
): Reader {
  const endpoint = new URL("/api/benchmark/photo-import", url);
  return async (photos, signal) => {
    const body = new FormData();
    for (const photo of photos) body.append("photo", photo);
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body,
      signal,
    });
    if (!response.ok) {
      const message = await response
        .json()
        .then((json: unknown) => (json as { error?: unknown }).error)
        .catch(() => undefined);
      throw new Error(
        `${String(response.status)}${typeof message === "string" ? ` ${message}` : ""}`,
      );
    }
    const { usage, ...answer } = (await response.json()) as PhotoAnswer & {
      usage: Usage;
    };
    if (checkSheet(answer.content).length > 0) {
      throw new Error("The endpoint answered with an invalid sheet");
    }
    return { answer, usage };
  };
}

// A short name for a deployment, for the run's folder: "production",
// "pr-197" for a pull request's preview, "local" for local dev, otherwise
// its host name.
export function deploymentName(url: string): string {
  const { hostname } = new URL(url);
  if (hostname === new URL(PRODUCTION_URL).hostname) return "production";
  const preview = /^pr-(\d+)-/.exec(hostname);
  if (preview) return `pr-${preview[1] ?? ""}`;
  if (hostname === "localhost" || hostname === "127.0.0.1") return "local";
  return hostname;
}
