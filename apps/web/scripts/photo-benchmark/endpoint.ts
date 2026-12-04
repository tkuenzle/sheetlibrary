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

// A request the endpoint refused or failed, with its status and message.
export class EndpointError extends Error {
  constructor(
    readonly status: number,
    detail?: string,
  ) {
    super(`${String(status)}${detail === undefined ? "" : ` ${detail}`}`);
  }
}

async function endpointError(response: Response): Promise<EndpointError> {
  const message = await response
    .json()
    .then((json: unknown) => (json as { error?: unknown }).error)
    .catch(() => undefined);
  return new EndpointError(
    response.status,
    typeof message === "string" ? message : undefined,
  );
}

function endpointURL(url: string): URL {
  return new URL("/api/benchmark/photo-import", url);
}

// Checks the key with a request without photos. The endpoint checks the key
// before it reads anything, so the right key gets "400 No photos", and no
// model is called. Throws an EndpointError otherwise, 401 for a wrong key.
export async function checkKey(
  url: string,
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchImpl(endpointURL(url), {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: new FormData(),
  });
  if (response.status !== 400) throw await endpointError(response);
}

// A reader for the deployment at `url`, with its benchmark key. A refused or
// failed request throws an EndpointError.
export function endpointReader(
  url: string,
  key: string,
  fetchImpl: typeof fetch = fetch,
): Reader {
  const endpoint = endpointURL(url);
  return async (photos, signal) => {
    const body = new FormData();
    for (const photo of photos) body.append("photo", photo);
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body,
      signal,
    });
    if (!response.ok) throw await endpointError(response);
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
