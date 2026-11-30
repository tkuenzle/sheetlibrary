// The setups the benchmark can run: a model with its settings, and what its
// tokens cost. A new model is a new entry here; the run doesn't change.
import {
  type PhotoReading,
  readPhotosWithClaude,
} from "../../app/photos/claude-photo-model.server";
import { fakeAnswer } from "../../app/photos/fake-photo-model.server";

// Reads one song's photos, in page order.
export type Reader = (
  photos: File[],
  signal: AbortSignal,
) => Promise<PhotoReading>;

// What a setup reads from the environment to reach the model.
export interface Gateway {
  url: string;
  token: string;
  anthropicKey: string;
}

export interface Setup {
  name: string;
  // What the run records about the setup.
  model: string;
  settings: Record<string, string>;
  // List prices in dollars per million tokens. Thinking counts as output.
  prices: { input: number; output: number };
  // Whether it calls a real model through the gateway.
  needsGateway: boolean;
  reader: (gateway: Gateway) => Reader;
}

export const SETUPS: Setup[] = [
  {
    name: "opus-5.5-low",
    model: "claude-opus-5-5",
    settings: { effort: "low" },
    prices: { input: 4, output: 20 },
    needsGateway: true,
    reader: (gateway) =>
      readPhotosWithClaude(
        {
          apiKey: gateway.anthropicKey,
          gatewayURL: gateway.url,
          gatewayToken: gateway.token,
        },
        { model: "claude-opus-5-5", effort: "low" },
      ),
  },
  // The app's fake, which answers "Amazing Grace" for any photos. It tries a
  // run end to end without calling a model.
  {
    name: "fake",
    model: "fake",
    settings: {},
    prices: { input: 0, output: 0 },
    needsGateway: false,
    reader: () => () =>
      Promise.resolve({
        text: fakeAnswer,
        model: "fake",
        inputTokens: 0,
        outputTokens: 0,
      }),
  },
];

export function findSetup(name: string): Setup | undefined {
  return SETUPS.find((setup) => setup.name === name);
}

export function dollars(setup: Setup, reading: PhotoReading): number {
  return (
    (reading.inputTokens * setup.prices.input +
      reading.outputTokens * setup.prices.output) /
    1_000_000
  );
}
