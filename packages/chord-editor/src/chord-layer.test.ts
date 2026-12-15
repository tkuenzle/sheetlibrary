import { describe, expect, it } from "vitest";

import { labelClass } from "./chord-layer";
import type { Chord } from "./schema";
import { chord } from "./test-helpers";

describe("labelClass", () => {
  const g: Chord = { id: "a", ...chord("G") };
  const guessed: Chord = {
    ...g,
    likelihood: 0.52,
    alternatives: [{ root: "C", likelihood: 0.31 }],
  };

  // Scenario "One chord to check".
  it("marks a chord with alternatives, and not one without", () => {
    expect(labelClass(guessed, null, true, false)).toBe(
      "chord-label has-alternatives",
    );
    expect(labelClass(g, null, true, false)).toBe("chord-label");
  });

  it("marks it in a dimmed section and when selected too", () => {
    expect(labelClass(guessed, "a", false, true)).toBe(
      "chord-label is-selected is-inert is-dimmed has-alternatives",
    );
  });
});
