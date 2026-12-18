export const MAX_AUDIO = 25_000_000;

export const steps = {
  preparing: "Preparing the recording…",
  vocals: "Separating the vocals…",
  lyrics: "Matching the lyrics…",
  beat: "Finding the beat…",
  chords: "Finding the chords…",
  placing: "Placing the chords…",
};
export type Step = keyof typeof steps;
