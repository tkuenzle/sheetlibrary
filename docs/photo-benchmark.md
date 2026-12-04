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
