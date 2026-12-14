import Anthropic from "@anthropic-ai/sdk";
import { PHOTO_ANSWER_PROMPT } from "chordsheet";

import type { PhotoModel } from "./photo-model.server";

// List prices in dollars per million tokens, by the model that answered.
// Thinking counts as output. A model that isn't here gets no cost.
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
};

function dollars(model: string, inputTokens: number, outputTokens: number) {
  const price = PRICES[model];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

// Reads photos with Claude, through the AI gateway in infra/, which only
// takes requests with its token. gatewayURL is the gateway's base, without a
// provider route. The model and effort are the ones the photo
// import spike chose to start with (docs/photo-import-spike.md); #102 picks
// the final ones.
export function claudePhotoModel({
  apiKey,
  gatewayURL,
  gatewayToken,
}: {
  apiKey: string;
  gatewayURL: string;
  gatewayToken: string;
}): PhotoModel {
  // The SDK sends an API key as "Authorization: Bearer", which the gateway
  // doesn't take as the Anthropic key: it then bills the call to Cloudflare's
  // unified billing. So the key goes in x-api-key instead.
  const client = new Anthropic({
    apiKey: null,
    baseURL: `${gatewayURL}/anthropic`,
    defaultHeaders: {
      "x-api-key": apiKey,
      "cf-aig-authorization": `Bearer ${gatewayToken}`,
    },
  });
  return async (photos, signal) => {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    for (const [index, photo] of photos.entries()) {
      content.push({ type: "text", text: `Page ${String(index + 1)}` });
      content.push({
        type: "image",
        source: {
          type: "base64",
          // Not checked here: the API refuses a type it can't read.
          media_type:
            photo.type as Anthropic.Beta.BetaBase64ImageSource["media_type"],
          data: new Uint8Array(await photo.arrayBuffer()).toBase64(),
        },
      });
    }
    // Streamed, since a hard song takes up to two minutes and a request that
    // sends nothing for that long can be cut off.
    const message = await client.beta.messages
      .stream(
        {
          model: "claude-opus-5-5",
          max_tokens: 64000,
          output_config: { effort: "low" },
          system: PHOTO_ANSWER_PROMPT,
          messages: [{ role: "user", content }],
          // If Opus refuses, the API runs the request again on another model
          // in the same call.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal },
      )
      .finalMessage();
    if (message.stop_reason !== "end_turn") {
      throw new Error(
        `The model stopped with ${message.stop_reason ?? "no reason"}`,
      );
    }
    const { input_tokens: inputTokens, output_tokens: outputTokens } =
      message.usage;
    return {
      text: message.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join(""),
      model: message.model,
      inputTokens,
      outputTokens,
      dollars: dollars(message.model, inputTokens, outputTokens),
    };
  };
}
