# Photo benchmark

How well photo import reads real songbook pages, measured on the private test set (#191) with `pnpm --filter web photo-benchmark`. The plan is in `openspec/changes/photo-import-benchmark`. The songs are under copyright, so this page names them only by sheet id; the photos, the expected sheets and the sheets each run got back are in `sheetlibrary-dataset`.

## How a song is scored

Each song's photos are shrunk as the app shrinks them and sent to a deployment's benchmark endpoint (#196) three times. Each sheet that comes back is compared with the song's expected sheet and gets a score from 0 to 100:

```
score = 100 × (1 − cost of the answer's mistakes / cost of an empty answer)
```

| Mistake                                          | Cost |
| ------------------------------------------------ | ---- |
| Word wrong, missing or extra                     | 1    |
| Right word, but punctuation or case differs      | 0.25 |
| Chord wrong, missing or extra                    | 2    |
| Right chord on another syllable of the same line | 1    |
| Section break missing or extra                   | 1    |
| Line break in another place                      | 0.25 |
| Section label differs                            | 0.25 |
| Title differs                                    | 1    |

100 is the expected sheet exactly; 0 means fixing the answer costs as much as typing the song in. Wrong chords cost the most because they only show while playing. The columns per kind say how many of the 100 points each kind of mistake took. Cost and time are not part of the score: cost is what the endpoint reports at list prices, and time runs from sending the photos to the answer.

The costs are in `COSTS` in `apps/web/scripts/photo-benchmark/score.ts`. After changing them, `--rescore` scores saved runs again without new readings.

## Runs

### Baseline: production on raw photos (2026-12-04)

Production as photo import runs today: Opus 5.5 at low effort, the photos as taken, 10 songs of one page each.

https://sheetlibrary.com. 3 readings per song, photos at 2236 px. Answered by claude-opus-5-5 (30).

**Mean score 85.6**, worst song `UUQemVkVs0Ca` at 69.4. $0.04 and 6 s per reading on average.

Points lost by kind are means over the readings.

| Sheet          | Score | Range     | Words | Punct. | Chord names | Chord places | Sections | Line breaks | Labels | Title | Cost  | Time |
| -------------- | ----- | --------- | ----- | ------ | ----------- | ------------ | -------- | ----------- | ------ | ----- | ----- | ---- |
| `Rz8kumo1cC9R` | 75.4  | 74.7–76.5 | 3.5   | 0.0    | 7.4         | 12.1         | 0.0      | 1.6         | 0.0    | 0.0   | $0.04 | 6 s  |
| `BPxmB7N6730z` | 95.6  | 95.2–96.1 | 0.3   | 0.0    | 0.0         | 3.1          | 0.0      | 1.0         | 0.0    | 0.0   | $0.04 | 7 s  |
| `9b8uaklHI0HX` | 89.6  | 89.2–90.4 | 5.2   | 0.0    | 0.0         | 5.2          | 0.0      | 0.0         | 0.0    | 0.0   | $0.03 | 3 s  |
| `rReT3wMydSmf` | 75.3  | 72.9–77.1 | 1.5   | 0.0    | 20.5        | 2.6          | 0.0      | 0.0         | 0.1    | 0.0   | $0.04 | 7 s  |
| `DaYp6kvE9mGv` | 92.2  | 84.8–95.9 | 2.7   | 0.0    | 0.0         | 4.9          | 0.0      | 0.2         | 0.0    | 0.0   | $0.04 | 7 s  |
| `xD6UeVo6tHdp` | 98.3  | 98.3–98.3 | 1.7   | 0.0    | 0.0         | 0.0          | 0.0      | 0.0         | 0.0    | 0.0   | $0.03 | 2 s  |
| `bB0NKlzuY6tc` | 91.7  | 89.2–94.9 | 0.6   | 1.3    | 0.8         | 3.9          | 0.0      | 1.6         | 0.0    | 0.0   | $0.05 | 9 s  |
| `UUQemVkVs0Ca` | 69.4  | 65.1–76.1 | 17.0  | 0.3    | 9.0         | 2.9          | 0.3      | 1.1         | 0.0    | 0.0   | $0.03 | 5 s  |
| `OjrfbVzess_1` | 91.6  | 89.2–95.0 | 0.3   | 0.0    | 1.2         | 5.6          | 0.0      | 1.1         | 0.0    | 0.3   | $0.04 | 6 s  |
| `-8NEizVEEBgz` | 77.2  | 76.4–77.6 | 0.9   | 0.0    | 15.3        | 6.0          | 0.0      | 0.6         | 0.0    | 0.0   | $0.03 | 3 s  |

### GPT 6.2 sol on raw photos, preview of #199 (2026-12-05)

The preview of #199 at commit `e57a40e` (tag `benchmark/2026-12-05-pr-199`), before #200: GPT 6.2 sol at medium reasoning, the photos as taken at original detail, no prompt caching, and the prompt written for Claude, unchanged. A run at high reasoning was stopped partway, since it was too slow.

https://pr-199-sheetlibrary-preview.timon-kuenzle.workers.dev. 3 readings per song, photos at 2236 px. Answered by gpt-6.2-sol (30).

**Mean score 86.4**, worst song `DaYp6kvE9mGv` at 51.8. $0.02 and 16 s per reading on average.

Points lost by kind are means over the readings.

| Sheet          | Score | Range       | Words | Punct. | Chord names | Chord places | Sections | Line breaks | Labels | Title | Cost  | Time |
| -------------- | ----- | ----------- | ----- | ------ | ----------- | ------------ | -------- | ----------- | ------ | ----- | ----- | ---- |
| `Rz8kumo1cC9R` | 92.8  | 91.4–93.5   | 0.0   | 0.0    | 6.5         | 0.7          | 0.0      | 0.0         | 0.0    | 0.0   | $0.03 | 22 s |
| `BPxmB7N6730z` | 96.9  | 96.8–97.1   | 0.1   | 0.0    | 0.0         | 2.4          | 0.0      | 0.5         | 0.0    | 0.0   | $0.03 | 25 s |
| `9b8uaklHI0HX` | 92.8  | 91.6–94.0   | 3.6   | 0.0    | 0.0         | 3.2          | 0.0      | 0.4         | 0.0    | 0.0   | $0.02 | 8 s  |
| `rReT3wMydSmf` | 57.5  | 47.1–78.4   | 10.3  | 0.0    | 30.3        | 0.0          | 0.5      | 1.2         | 0.3    | 0.0   | $0.02 | 12 s |
| `DaYp6kvE9mGv` | 51.8  | 51.4–52.5   | 19.9  | 0.0    | 21.9        | 3.8          | 0.9      | 1.2         | 0.5    | 0.0   | $0.02 | 12 s |
| `xD6UeVo6tHdp` | 100.0 | 100.0–100.0 | 0.0   | 0.0    | 0.0         | 0.0          | 0.0      | 0.0         | 0.0    | 0.0   | $0.01 | 3 s  |
| `bB0NKlzuY6tc` | 95.4  | 93.5–97.2   | 1.2   | 0.5    | 0.0         | 1.7          | 0.9      | 0.0         | 0.2    | 0.0   | $0.03 | 24 s |
| `UUQemVkVs0Ca` | 84.8  | 71.7–91.7   | 8.1   | 0.1    | 4.8         | 1.6          | 0.0      | 0.5         | 0.0    | 0.0   | $0.02 | 21 s |
| `OjrfbVzess_1` | 94.0  | 93.8–94.3   | 0.0   | 0.0    | 0.0         | 5.4          | 0.0      | 0.6         | 0.0    | 0.0   | $0.02 | 17 s |
| `-8NEizVEEBgz` | 98.1  | 97.4–98.7   | 0.0   | 0.0    | 0.0         | 1.3          | 0.0      | 0.6         | 0.0    | 0.0   | $0.02 | 11 s |

Compared with the baseline, GPT reads 8 songs better and 2 much worse:

| Sheet          | Opus 5.5 | GPT 6.2 sol | Change   |
| -------------- | -------- | ----------- | -------- |
| `Rz8kumo1cC9R` | 75.4     | 92.8        | +17.4    |
| `BPxmB7N6730z` | 95.6     | 96.9        | +1.3     |
| `9b8uaklHI0HX` | 89.6     | 92.8        | +3.2     |
| `rReT3wMydSmf` | 75.3     | 57.5        | −17.8    |
| `DaYp6kvE9mGv` | 92.2     | 51.8        | −40.4    |
| `xD6UeVo6tHdp` | 98.3     | 100.0       | +1.7     |
| `bB0NKlzuY6tc` | 91.7     | 95.4        | +3.7     |
| `UUQemVkVs0Ca` | 69.4     | 84.8        | +15.4    |
| `OjrfbVzess_1` | 91.6     | 94.0        | +2.4     |
| `-8NEizVEEBgz` | 77.2     | 98.1        | +20.9    |
| **Mean**       | **85.6** | **86.4**    | **+0.8** |

### German note names: #200 on raw photos (2026-12-07)

The baseline with the prompt from #200, which asks for English note names and translates German ones (#127). On `rReT3wMydSmf`, which prints `H` and `-is`, every chord now comes in right: it lost 20.5 points to chord names before, and none now. `DaYp6kvE9mGv` fell from 92.2 to 70.1 for another reason: its page prints the refrain once with the verses stacked, and all three readings left out the middle refrain. That cost 11 points in chord names, though each chord read was right (#201).

https://pr-200-sheetlibrary-preview.timon-kuenzle.workers.dev. 3 readings per song, photos at 2236 px. Answered by claude-opus-5-5 (30).

**Mean score 88.7**, worst song `DaYp6kvE9mGv` at 70.1. $0.04 and 7 s per reading on average.

Points lost by kind are means over the readings.

| Sheet          | Score | Range     | Words | Punct. | Chord names | Chord places | Sections | Line breaks | Labels | Title | Cost  | Time |
| -------------- | ----- | --------- | ----- | ------ | ----------- | ------------ | -------- | ----------- | ------ | ----- | ----- | ---- |
| `Rz8kumo1cC9R` | 76.0  | 73.6–77.9 | 6.2   | 0.0    | 1.4         | 14.7         | 0.4      | 1.3         | 0.0    | 0.0   | $0.04 | 7 s  |
| `BPxmB7N6730z` | 96.3  | 95.7–96.7 | 0.4   | 0.0    | 0.0         | 3.0          | 0.0      | 0.3         | 0.0    | 0.0   | $0.04 | 9 s  |
| `9b8uaklHI0HX` | 92.8  | 88.0–95.2 | 3.2   | 0.0    | 0.0         | 4.0          | 0.0      | 0.0         | 0.0    | 0.0   | $0.03 | 4 s  |
| `rReT3wMydSmf` | 94.8  | 88.1–98.2 | 2.9   | 0.0    | 0.0         | 2.1          | 0.0      | 0.2         | 0.0    | 0.0   | $0.04 | 7 s  |
| `DaYp6kvE9mGv` | 70.1  | 67.7–72.7 | 12.5  | 0.0    | 11.0        | 5.0          | 0.5      | 0.8         | 0.1    | 0.0   | $0.04 | 6 s  |
| `xD6UeVo6tHdp` | 96.7  | 95.0–98.3 | 2.2   | 0.0    | 0.0         | 1.1          | 0.0      | 0.0         | 0.0    | 0.0   | $0.03 | 3 s  |
| `bB0NKlzuY6tc` | 93.0  | 92.6–93.9 | 0.6   | 1.5    | 0.0         | 3.0          | 0.0      | 1.9         | 0.0    | 0.0   | $0.05 | 9 s  |
| `UUQemVkVs0Ca` | 87.3  | 84.0–89.0 | 6.9   | 0.3    | 2.1         | 1.7          | 0.3      | 1.3         | 0.0    | 0.0   | $0.05 | 11 s |
| `OjrfbVzess_1` | 93.5  | 91.4–96.8 | 0.2   | 0.0    | 0.0         | 6.0          | 0.0      | 0.1         | 0.0    | 0.3   | $0.04 | 6 s  |
| `-8NEizVEEBgz` | 86.4  | 80.2–97.4 | 0.4   | 0.0    | 6.8         | 6.0          | 0.0      | 0.4         | 0.0    | 0.0   | $0.04 | 8 s  |

### GPT 6.2 sol at low reasoning, with #200's prompt, preview of #199 (2026-12-08)

The preview of #199 at commit `c77864e`, rebased on #200: GPT 6.2 sol at low reasoning, the photos as taken at original detail, no prompt caching, and the prompt from #200. Medium took 16 s per reading, so this run tries low. Run through a local proxy that adds the preview's benchmark key; the run is in `runs/2026-12-08-pr-199`.

https://pr-199-sheetlibrary-preview.timon-kuenzle.workers.dev. 3 readings per song, photos at 2236 px. Answered by gpt-6.2-sol (30).

**Mean score 86.6**, worst song `DaYp6kvE9mGv` at 51.1. $0.02 and 8 s per reading on average ($0.016 and 7.6 s, against $0.040 and 7.0 s for Opus with the same prompt).

Points lost by kind are means over the readings.

| Sheet          | Score | Range       | Words | Punct. | Chord names | Chord places | Sections | Line breaks | Labels | Title | Cost  | Time |
| -------------- | ----- | ----------- | ----- | ------ | ----------- | ------------ | -------- | ----------- | ------ | ----- | ----- | ---- |
| `Rz8kumo1cC9R` | 96.4  | 95.3–97.4   | 0.4   | 0.0    | 0.2         | 2.9          | 0.0      | 0.1         | 0.0    | 0.0   | $0.02 | 8 s  |
| `BPxmB7N6730z` | 96.6  | 96.4–97.1   | 0.0   | 0.0    | 0.0         | 3.1          | 0.0      | 0.2         | 0.0    | 0.0   | $0.02 | 9 s  |
| `9b8uaklHI0HX` | 90.4  | 90.4–90.4   | 6.0   | 0.0    | 0.0         | 3.6          | 0.0      | 0.0         | 0.0    | 0.0   | $0.01 | 4 s  |
| `rReT3wMydSmf` | 58.4  | 58.4–58.4   | 15.4  | 0.0    | 23.4        | 0.4          | 0.7      | 1.3         | 0.4    | 0.0   | $0.01 | 6 s  |
| `DaYp6kvE9mGv` | 51.1  | 50.7–51.4   | 20.9  | 0.0    | 21.9        | 3.7          | 0.9      | 1.1         | 0.5    | 0.0   | $0.01 | 6 s  |
| `xD6UeVo6tHdp` | 100.0 | 100.0–100.0 | 0.0   | 0.0    | 0.0         | 0.0          | 0.0      | 0.0         | 0.0    | 0.0   | $0.01 | 3 s  |
| `bB0NKlzuY6tc` | 94.7  | 94.1–95.3   | 1.6   | 0.4    | 0.0         | 2.2          | 0.9      | 0.0         | 0.2    | 0.0   | $0.02 | 17 s |
| `UUQemVkVs0Ca` | 89.8  | 89.1–91.2   | 6.2   | 0.1    | 2.1         | 1.4          | 0.0      | 0.4         | 0.0    | 0.0   | $0.01 | 6 s  |
| `OjrfbVzess_1` | 93.6  | 93.1–93.9   | 0.9   | 0.0    | 0.0         | 5.1          | 0.0      | 0.4         | 0.0    | 0.0   | $0.02 | 9 s  |
| `-8NEizVEEBgz` | 95.1  | 91.7–98.1   | 0.0   | 0.0    | 0.0         | 4.3          | 0.0      | 0.6         | 0.0    | 0.0   | $0.01 | 8 s  |

Compared with Opus 5.5 on the same prompt (#200), GPT reads 7 songs as well or better and 3 worse:

| Sheet          | Opus 5.5 | GPT 6.2 sol | Change   |
| -------------- | -------- | ----------- | -------- |
| `Rz8kumo1cC9R` | 76.0     | 96.4        | +20.4    |
| `BPxmB7N6730z` | 96.3     | 96.6        | +0.3     |
| `9b8uaklHI0HX` | 92.8     | 90.4        | −2.4     |
| `rReT3wMydSmf` | 94.8     | 58.4        | −36.4    |
| `DaYp6kvE9mGv` | 70.1     | 51.1        | −19.0    |
| `xD6UeVo6tHdp` | 96.7     | 100.0       | +3.3     |
| `bB0NKlzuY6tc` | 93.0     | 94.7        | +1.7     |
| `UUQemVkVs0Ca` | 87.3     | 89.8        | +2.5     |
| `OjrfbVzess_1` | 93.5     | 93.6        | +0.1     |
| `-8NEizVEEBgz` | 86.4     | 95.1        | +8.7     |
| **Mean**       | **88.7** | **86.6**    | **−2.1** |

The two songs GPT loses are the pages #201 is about: the refrain printed once, with the verses stacked under one staff. The expected sheets sing the refrain after each verse, five sections in all. Every reading by GPT gave three: the refrain once, then the verses, so the points lost under words and chord names are the two refrains it left out. The chords it did write match the expected ones. Opus wrote all five sections on `rReT3wMydSmf` and left out one refrain on `DaYp6kvE9mGv`.

## Decision: photo import switches to GPT 6.2 sol (2026-12-08)

Production reads photos with GPT 6.2 sol at low reasoning from #199 on. Against the starting bar from #192, with the same prompt:

- The mean is 2.1 points lower, just past the 2 the bar allowed.
- The cost is 39% of Opus, well under the 75% the bar allowed.
- Two songs are more than 10 points worse, where the bar allowed none.

It switches anyway. Both losses are the left-out refrains of #201, which hold Opus back too, and GPT reads the chords on those pages right. On the other songs it reads as well as Opus or better, in about the same time, for well under half the price. Setting production's `PHOTO_MODEL` back to `claude` undoes the switch.
