import { PHOTO_ANSWER_PROMPT } from "chordsheet";
import OpenAI from "openai";

import type { PhotoModel } from "./photo-model.server";

// List prices in dollars per million tokens, by the model that answered.
// Reasoning counts as output. A model that isn't here gets no cost.
const PRICES: Record<string, { input: number; output: number }> = {
  "gpt-6.2-sol": { input: 2, output: 10 },
};

// A dated snapshot, such as gpt-6.2-sol-2026-11-20, costs what its model does.
function dollars(model: string, inputTokens: number, outputTokens: number) {
  const price =
    PRICES[model] ?? PRICES[model.replace(/-\d{4}-\d{2}-\d{2}$/, "")];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

// Reads photos with GPT 6.2 sol, through the AI gateway's OpenAI route. The
// OpenAI key goes in Authorization and the gateway token in
// cf-aig-authorization. A refusal fails the reading: nothing falls back to
// another model. See openspec/specs/photo-import.
export function gptPhotoModel({
  apiKey,
  gatewayURL,
  gatewayToken,
}: {
  apiKey: string;
  gatewayURL: string;
  gatewayToken: string;
}): PhotoModel {
  const client = new OpenAI({
    apiKey,
    baseURL: `${gatewayURL}/openai`,
    defaultHeaders: { "cf-aig-authorization": `Bearer ${gatewayToken}` },
  });
  return async (photos, signal) => {
    const content: OpenAI.Responses.ResponseInputContent[] = [];
    for (const [index, photo] of photos.entries()) {
      content.push({ type: "input_text", text: `Page ${String(index + 1)}` });
      const data = new Uint8Array(await photo.arrayBuffer()).toBase64();
      content.push({
        type: "input_image",
        // "original" keeps the photo's size. "high" would shrink it below
        // what the app sends.
        detail: "original",
        // Not checked here: the API refuses a type it can't read.
        image_url: `data:${photo.type};base64,${data}`,
      });
    }
    // Streamed, since a hard song can take minutes and a request that sends
    // nothing for that long can be cut off.
    const response = await client.responses
      .stream(
        {
          model: "gpt-6.2-sol",
          instructions: PHOTO_ANSWER_PROMPT,
          input: [{ role: "user", content }],
          // High was too slow on the full test set, and medium took 16 s per
          // reading against Opus's 6 s.
          reasoning: { effort: "low" },
          max_output_tokens: 64000,
          // The Responses API keeps responses for later turns unless told
          // not to. The photos are not kept.
          store: false,
          // OpenAI caches the start of each request unless told not to: the
          // prompt and the photos. Every song's photos are new, so the cache
          // is only written, at a higher price, and it keeps the photos for at
          // least 30 minutes. "explicit" with no cache points caches nothing.
          prompt_cache_options: { mode: "explicit" },
        },
        { signal },
      )
      .finalResponse();
    if (response.status !== "completed") {
      throw new Error(
        `The model stopped with ${response.incomplete_details?.reason ?? response.status ?? "no status"}`,
      );
    }
    const parts = response.output.flatMap((item) =>
      item.type === "message" ? item.content : [],
    );
    if (parts.some((part) => part.type === "refusal")) {
      throw new Error("The model stopped with refusal");
    }
    const inputTokens = response.usage?.input_tokens ?? 0;
    const outputTokens = response.usage?.output_tokens ?? 0;
    return {
      text: parts
        .flatMap((part) => (part.type === "output_text" ? [part.text] : []))
        .join(""),
      model: response.model,
      inputTokens,
      outputTokens,
      dollars: response.usage
        ? dollars(response.model, inputTokens, outputTokens)
        : null,
    };
  };
}
