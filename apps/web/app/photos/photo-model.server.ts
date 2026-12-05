import { claudePhotoModel } from "./claude-photo-model.server";
import { fakePhotoModel } from "./fake-photo-model.server";
import { gptPhotoModel } from "./gpt-photo-model.server";

// What a model gives for one reading: its text in the photo answer format
// (chordsheet's readPhotoAnswer), the model that answered, which may be
// another model when the first one refuses, the tokens it took, and their
// cost in dollars at list prices, or null when the price isn't known.
export interface PhotoReading {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  dollars: number | null;
}

// A model that reads photos of one song, in page order. It stops when the
// signal aborts. See openspec/specs/photo-import.
export type PhotoModel = (
  photos: File[],
  signal: AbortSignal,
) => Promise<PhotoReading>;

// What picking a model reads from the worker's environment.
export interface PhotoModelEnv {
  PHOTO_MODEL: string;
  PHOTO_GATEWAY_URL: string;
  PHOTO_GATEWAY_TOKEN: string;
  // Each set only where its model is used.
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  PHOTO_FAKE_DELAY_SECONDS?: string;
}

// PHOTO_MODEL picks the model: "claude" or "gpt" in production and
// previews, "fake" in local dev and the end-to-end tests. Any other value, or
// a real model without its key, is an error, so nothing falls back to the
// fake or to another model by accident.
export function pickPhotoModel(env: PhotoModelEnv): PhotoModel {
  const gateway = {
    gatewayURL: env.PHOTO_GATEWAY_URL,
    gatewayToken: env.PHOTO_GATEWAY_TOKEN,
  };
  switch (env.PHOTO_MODEL) {
    case "claude":
      return claudePhotoModel({
        apiKey: required(env.ANTHROPIC_API_KEY, "ANTHROPIC_API_KEY"),
        ...gateway,
      });
    case "gpt":
      return gptPhotoModel({
        apiKey: required(env.OPENAI_API_KEY, "OPENAI_API_KEY"),
        ...gateway,
      });
    case "fake":
      return fakePhotoModel(Number(env.PHOTO_FAKE_DELAY_SECONDS ?? "0"));
    default:
      throw new Error(`Unknown PHOTO_MODEL: ${env.PHOTO_MODEL}`);
  }
}

function required(key: string | undefined, name: string): string {
  if (!key) throw new Error(`PHOTO_MODEL needs ${name}`);
  return key;
}
