# Recording benchmark (#210)

## Review a recording

Use a private checkout of `sheetlibrary-dataset` with the MP3s pulled through Git LFS. From the app repository, with dependencies installed:

```sh
pnpm --filter web audio-benchmark review ../sheetlibrary-dataset xD6UeVo6tHdp 9b8uaklHI0HX
```

Open the local URL it prints. The first visit copies each printed sheet into `audio/references/<id>/reference.json` in the private checkout. The MP3 stays in place. Save drafts there as you go. Use the ten spike songs for tuning. For a fresh independent song, pass `--test` before its ID on first use. Keep that song and all its variants out of tuning.

1. Play the recording. Transpose to its key and write out every repeat. Copy a section and move it into place with the editor's section controls. For `9b8uaklHI0HX`, listen for the repeat missing from the printed sheet. Save a draft.
2. For line playback, choose **Time lines on Modal**. This runs the models in the `main` environment using your local Modal login. It costs GPU time. The recording and lyrics go to Modal, which may retain them for up to seven days. Both this button and a full benchmark run save playback times for the complete lyrics. After changing words or repeats, save and time the lines again.
3. Replay a line with its play button or seek manually if the timing is off. Slow down with the speed menu. Click the line to activate it, edit chords, drag them to the right syllable and add any missing ones with Cmd/Ctrl+K. Keep the chords you would play, including details like G7. For an instrumental, choose **Copy chords only** beside a section. It inserts the changes directly below, keeping each line that has chords. Move the new section into place with the editor controls.
4. Save a draft to refresh the line list. Mark uncertain lines **Unsure**. For example, for an unaccompanied passage you can keep the changes you would play and skip judging them. Check **Omit** on the occurrence of a repeated line to leave it out of the shorter input. The complete reference keeps those lines.
5. Check the result by ear. **Mark reviewed** saves it for the benchmark. Move to the next song. Review and commit the references only in the private checkout.

For a browser check, leave the review server running and run `pnpm --filter web exec node scripts/audio-benchmark/check-review.ts` with its URL as the last argument. It uses the player with a made-up sheet and simulated cues. It does not spend GPU time or save over the reference.

## Check disagreements by ear

After a run, open a second review with one or more saved run IDs:

```sh
pnpm --filter web audio-benchmark compare ../sheetlibrary-dataset 2026-12-21T07-20-35.297Z 2026-12-20T09-27-52.297Z
```

The page uses the successful complete imports and their saved line times. It makes no calls to Modal. Each stop is a sung line or instrumental passage where a chord change or its position differs from the first review. It skips differences in how often a held chord is written. When you reveal an import, both sheets show all the symbols as written. Uncheck **Include bass & extension differences** to skip passages that agree under simplified scoring.

1. Pick a disagreement. **Replay with context** includes two seconds on either side where available. Timing is approximate, especially for instrumental breaks. On a phone, drag the timeline or skip five seconds in either direction to leave the replay and listen freely.
2. Decide what you would play. **Reveal import** shows the imported chords before their letters. Moving on hides the import again.
3. Correct the highlighted passage in the editor, mark it **Unsure** or leave it unchanged. **Add intro** beside Transpose works even when both sheets lack an intro. For a missing break or outro, choose **Add instrumental**. Each starts with one editable chord. Save a draft after structural changes. Changing sung words or their order disables automatic line selection because the run uses the original lyrics.
4. **Save draft** and **Mark reviewed** write only to `audio/comparisons/<run ID>/<sheet ID>.json` in the private checkout. Reopen the same run to continue. The list always compares the two original sheets. Inspect the second copy before using any corrections in the benchmark. Neither the first reference nor historical scores change.

## Run and rescore

Install the Modal CLI version in `services/audio-import/README.md` and sign in to the workspace with access to `main`. With the two references marked reviewed, run:

```sh
pnpm --filter web audio-benchmark run ../sheetlibrary-dataset xD6UeVo6tHdp 9b8uaklHI0HX
```

Each song gets one paid job with complete lyrics. Each song with omissions gets another with shorter lyrics. The script uses the pipeline in this checkout and the production threshold in `apps/web/wrangler.jsonc`. It prints a run ID on stderr and the report as JSON on stdout. Keep `audio/runs/<run ID>/run.json` private: it holds the reference, input, raw guesses, times and costs. A failed reading is counted and the command exits with an error after reporting the others.

To repeat the scoring offline, set `RUN_ID` to the ID printed by the first command. For the pilot:

```sh
RUN_ID=2026-12-20T09-27-52.297Z
pnpm --filter web audio-benchmark rescore ../sheetlibrary-dataset "$RUN_ID"
```

New successful readings in `run.json` include `job.evidence`. All times are in seconds. `beats` lists `[start, end, chord]` before placement, with `null` for silence. `downbeats` marks bar starts. Each entry in `words` gives the zero-based line and word offset (`start`), the word's `t0` and `t1`, and letter starts (`chars`) and ends (`ends`) by offset within the word. Use these to check which changes fell in a break and which reached the sheet. Older runs still rescore without this evidence.

Each completed run saves `summary.json` beside `run.json`. Its `groups` are the original report, including failures. `scoringVersion` identifies the rules that produced it. Bump `scoringVersion` in `report.ts` whenever a change can affect scores for saved answers. Commit both files and the reviewed `reference.json` files in the private dataset. Leave `playback.json` out of Git.

Rescoring uses the saved inputs, answers and threshold with the current scoring rules. It prints the new report and leaves both files unchanged. Both commands group results by set and lyric variant. `delta` subtracts the latest earlier result for the same recording, reference and input variant. An overall delta needs a match for every scored song. `repeatDelta` subtracts the complete reading on the same retained lines. Rates are fractions, `editsPer100` is a count per hundred, and `null` means unavailable.

`seconds` measures processing in the L4 job, including CPU work with the GPU reserved. `elapsed` also covers starting Modal and transferring data. `usd` estimates processing cost using the [Modal rates](https://modal.com/pricing) saved with the run for an L4, four cores and 16 GiB of memory. It excludes startup, credits and transfers. Both chord scores describe the same jobs, so count the costs once.

`repeats` counts lines the lyrics left out: `restored` by the import, still `missing`, and `extra` lines added elsewhere. Each line has to be added between the right supplied lines, so a copy placed among passes with the same words counts as both missing and extra even when the finished lyrics are right. `job.added` in `run.json` lists the added sung lines, counting from zero in the finished sheet. The chord scores, highlights and `compare` leave those lines out, so they judge the same supplied lines as older runs. `cues` are numbered by supplied line, `evidence.words` by finished line.

## Repeat experiment (#205)

Run `pnpm --filter web audio-benchmark repeats ../sheetlibrary-dataset 9b8uaklHI0HX` with the same Modal setup as above. Append other IDs to compare more songs. Each recording gets one paid job. It shares vocals, recognition scores, beats and chord evidence across inputs and methods. Save the run ID printed on stderr. `pnpm --filter web audio-benchmark repeat-rescore ../sheetlibrary-dataset RUN_ID` repeats the scoring offline. Keep `audio/repeats/<run ID>` private. It includes transcripts, reviews, guesses and playback times.

Each output row covers one recording. `seconds` and `usd` at the top level cover the entire job. `shared` gives the seconds spent on shared audio analysis. Each reading estimates the time and cost of alignment, finding repeats and placing chords after that analysis. It includes the original alignment even when reused. Compare readings directly; adding them up would count work twice. `transcription` compares the raw words with the complete review before either input guides the result.

`pnpm --filter web audio-benchmark repeat-baseline ../sheetlibrary-dataset 2026-12-23T11-04-06.243Z` checks the saved answers offline. Across the seven shorter inputs the original importer misses 88 lines that occur verbatim in the input and six with different wording.

Match added lines in order between the same supplied lines. A pair can differ by up to half the longer line's characters after lowercasing and joining the words with spaces. Count unmatched omissions as missing and unmatched additions as extra. Report false additions on complete inputs separately.

`passages` treats each consecutive run of omitted sung lines as one passage. Count it as `whole` if every line matched in that gap, `partial` if only some did and `missed` otherwise. Extra lines are counted separately. `text` checks the final lyrics independently of the chosen gaps. Match as many identical trimmed lines as possible in order. Report the remaining reviewed lines as `missing` and the remaining output lines as `extra`. A changed word costs a whole line in this check. Moving a copy between identical passes can leave the final text unchanged.

New runs include `grouped` and `warped` alongside `current`, `guided`, `vocals` and `free`. Both passage methods require at least two consecutive matches in a supplied section. `grouped` compares each line at the original speed. `warped` allows local changes of speed. Earlier runs still rescore with just their original methods.

On matched lines, count word insertions, deletions and substitutions separately for verbatim and varied repeats. Divide by reviewed words in each group. For chord placement, map letters through the text edits before checking the chord and its position against that pass. Report exact and simplified hits, imported and reviewed changes separately on recovered and supplied lines. Missed lines stay in the line counts.

To listen to the [first comparison](audio-import-repeats.md), run:

```sh
pnpm --filter web audio-benchmark repeat-review ../sheetlibrary-dataset 2026-12-23T21-07-35.766Z 2026-12-23T21-10-42.812Z
```

Open the local URL. Check the six changed lines first, then the 13 omitted passages in singing order. Playback includes two seconds of context on either side. Expand the comparison to see where the methods disagree. **Save and continue** writes your verdict and notes under `audio/repeats/<run ID>/listening/` in the private dataset. This leaves the review and measured results intact. No GPU call is needed.

### Compare known pairs

From `services/audio-import`, point `DATASET` at the private checkout. The first command uses Modal. It sends each recording with omissions and pairs of start and end times. It skips saved results. The second command scores the saved pairs offline.

```sh
RUN=2026-12-24T06-00-32.098Z
modal run --quiet --env main variation_job.py --dataset "$DATASET" --run-id "$RUN" --changed BPxmB7N6730z:18
python3 variation_score.py "$DATASET/audio/repeats/$RUN"
```

For each omitted line, use the closest supplied wording in the same song. Break ties by choosing the first supplied occurrence. Both clips use the complete import’s line times. `--changed` marks the extra change found by ear, with a sheet ID and one-based sung line number. It leaves the original benchmark intact. Keep the pairs and scores in `differences-local/` private.

For each song, take the 95th percentile (`p95`) and the highest score (`max`) among unchanged pairs in the other songs. Count a change only when its score exceeds the cutoff. `caught` counts changes flagged, `false` counts unchanged lines flagged and `noScore` counts pairs with no usable evidence. Missing scores never count as detections.

Methods ending in `Peak` use the highest average difference over a short stretch of the alignment. `falseForAll` shows how many unchanged pairs scored at least as high as the lowest-scoring change. This last check uses all the answers and describes the trade-off on these songs alone.

### Compare transcription on the mix and vocals

Use the same `DATASET` and `RUN` after comparing known pairs. From `services/audio-import`:

```sh
modal run --quiet --env main listening_job.py::main --dataset "$DATASET" --run-id "$RUN"
../../.venv/bin/python listening_score.py "$DATASET/audio/repeats/$RUN"
```

The first command runs the models on Modal. Add `--only SHEET_ID` for a pilot. Rerunning skips successful models and refuses to reuse a different request. Keep `transcripts/` private. It contains the requests, replies and chord placements. The second command runs offline. It reads `scoring/corrections.json` in the private run, keyed by sheet ID and one-based sung line number. Values are the full corrected lines. Use `{}` when there are no corrections. The scorer checks that the changes agree with the pair labels.

For each pair, `flagged` counts changed lines where the two transcripts differ. `false` counts that disagreement on unchanged lines. For two-clip prompts, `SAME` keeps the supplied line. Otherwise compare the reply with that line. `correct` counts changed lines reproduced in full. `wrong` counts unchanged lines with a wrong second transcript, even if the first transcript made the same mistake. `errors` counts word edits on the second performance alone.

`edges` tests a narrow edit to the copy. For a first or last word to change, at least two models must transcribe that word correctly in the source and agree on the new word in the repeat. `fewerErrors` and `moreErrors` sum the drops and increases in word errors per line compared with copying.

For whole songs, match lines in order, once each. Ignore case and punctuation throughout this trial. `lostSupplied` checks the input lines separately. `variantsPresent` counts reviewed lines absent from the input that appear in the output, even in the wrong place. `timed` requires matching words and a start within one second of the complete import. `variantsTimed` checks that condition on changed lines alone for each Voxtral transcript. A failed alignment earns no timed matches.

## Reading the scores

Compare the same recording in its reviewed key. Count changes in playing order, including instrumental chords in the gap where they occur. Skip unsure passages on both sides and report the two skipped counts. The missing-repeat comparison uses just the retained sung lines on both sides. An omitted chorus costs nothing; a misplaced chord in the next verse still counts.

- **Exact** matches root, suffix and bass by pitch and canonical spelling. F# and Gb agree. **Simplified** drops bass and extensions. G7 matches G, Am7 matches Am, and Bm7b5 matches Bdim. Major, minor, diminished, augmented and suspended forms stay distinct.
- **Held chords** count once, including across line breaks, instrumental breaks and sections. D D A and D A A both give D A. Keep the first position for each change. A D that opens a verse adds nothing after an intro ending on D, whether or not the import writes it again. Start again after a gap in the judged lines. The missing-repeat comparison skips instrumentals, so there each break is a gap. D followed by D7 counts twice under exact scoring and once under simplified scoring. `repeatedReference` and `repeatedImported` count ignored copies separately from unsure passages.
- **Edits per 100** = 100 × (wrong + missing + extra) / judged reference chords. Lower is better. Match in order with the fewest edits. Prefer the same position when two alignments cost the same. Each chord can match once.
- **Sung and instrumental changes** split `right`, `wrong`, `missing` and `extra` for each song and overall under both rules. For example, `missingSung` plus `missingInstrumental` equals `missing`. The split uses the same matches as the totals. A matched change counts on the reference's side.
- **Crossed** counts right changes that landed just across either end of an instrumental break. Only a run of equal chords touching the boundary on both sides can cross, and only when that leaves no more edits than before. A crossed change is recognized, never wrong, missing or extra. If the reference sings it, it counts under placement as neither exact nor within one. A crossed instrumental change has no placement score.
- **Placement** uses correctly recognized sung changes only. Exact means the reviewed letter. Within one includes the same syllable and its neighbors, using Swiss German syllable breaks. There are no time labels to enter.
- **Combined** counts a hit for a matching chord at the reviewed letter. Precision divides hits by imported sung changes, recall by reference sung changes. F1 is twice the hits divided by the sum of both counts. With two correct names, one a syllable late, and one extra, exact placement is 1/2, within one is 2/2, precision is 1/3, recall is 1/2 and F1 is 40%.
- **Review effort** divides all highlighted chords by all imported chords, including repeated symbols and unsure passages. **Error recall** divides highlighted wrong or extra chords by all wrong or extra chords. Report the error rate separately among judged marked and unmarked chords. If five highlights among 20 chords catch three of four errors, effort is 25%, recall is 75%, and the two error rates are 3/5 and 1/15. Missing changes have no highlight. Misplaced chords count under placement.
- **Alternatives** use wrong names paired to a reference change. Available means either other guess matches. Offered means the chord is also highlighted. Two correct alternatives with only one shown give 100% available and 50% offered. This measures a name correction; a misplaced chord still needs moving.
- **Budgets** use the lowest chosen likelihoods across a set and variant. Compare against the app threshold separately. Keep ties together, staying under or at the budget. Five budgets from 10% through 30% reuse the same guesses.

Overall rates use pooled counts. A rate with a zero denominator is unavailable. The examples are covered by `pnpm --filter web test scripts/audio-benchmark`.

## Two-song pilot, 2026-12-20

Three jobs on the tuning set, using the pipeline at `baabb35`. All succeeded. Exact and simplified scores agreed on these recordings. The pilot's `summary.json` preserves the original version 1 scores. The table uses version 2, saved separately as `summary-v2.json` for this pilot. It keeps sung changes on their own side of an instrumental break.

| Complete lyrics | Wrong | Missing | Extra | Sung hits | Combined F1 |
| --------------- | ----: | ------: | ----: | --------: | ----------: |
| `xD6UeVo6tHdp`  |     2 |       1 |     4 |     10/11 |       95.2% |
| `9b8uaklHI0HX`  |     0 |       2 |     4 |     43/51 |       86.0% |
| Pooled          |     2 |       3 |     8 |     53/62 |       87.6% |

All ten wrong or extra chords were instrumental. At 0.62, the app highlighted 5 of 93 imported chords and caught 1 of the 10 errors. Both wrong names had a matching alternative, and the editor offered one. Even at a 30% budget, highlights caught only 2 of 10.

For `9b8uaklHI0HX`, the first eight lines contributed 17 skipped reference changes and one skipped imported change. Including those lines would lower complete-input F1 from 86.0% to 72.9%.

Omitting the second eight-line pass reduced F1 from 81.8% to 55.1% on the same retained sung lines. Both readings had 27 exact hits for 34 reference changes. The number of imported changes on those lines went from 32 to 64.

The three jobs took 317 seconds of processing and 352 seconds elapsed in total. Estimated processing cost was $0.093. This small tuning run does not estimate performance on fresh recordings.

## Six-song tuning baseline, 2026-12-21

Seven new imports and the three pilot imports used the same pipeline and threshold (0.62). All ten succeeded. Scoring version 2 gives the following combined F1 scores with complete lyrics:

| Sheet          | Simplified | Exact |
| -------------- | ---------: | ----: |
| `xD6UeVo6tHdp` |      95.2% | 95.2% |
| `9b8uaklHI0HX` |      86.0% | 86.0% |
| `UUQemVkVs0Ca` |       0.0% |  0.0% |
| `-8NEizVEEBgz` |      65.1% | 50.6% |
| `Rz8kumo1cC9R` |       0.0% |  0.0% |
| `BPxmB7N6730z` |      57.0% | 27.9% |
| Pooled         |      49.3% | 37.5% |

The two zeroes reflect a one-semitone difference across each recording. In a separate check, moving just those two references up one semitone raised pooled F1 to 65.0% simplified and 52.4% exact. The baseline keeps the reviewed keys. The app highlighted 89 of 325 imported chords and caught 51 of 126 wrong or extra chords under the simplified rule.

Four recordings had omissions. On the same 144 judged sung changes, simplified F1 fell from 47.3% to 34.6% with shorter lyrics. Both inputs yielded 62 correct placements, while the number of imported changes rose from 118 to 214. Exact F1 fell from 38.2% to 27.4%.

## Second review and scoring version 3, 2026-12-21

All ten inputs still matched after the second review. We reused the saved answers and kept the first scores. These figures isolate the effect of counting held chords once, using the same six revised references and complete lyrics in both rows.

| Scoring   | Simplified instrumental edits | Simplified sung F1 | Exact sung F1 |
| --------- | ----------------------------: | -----------------: | ------------: |
| Version 2 |                            65 |              49.5% |         37.6% |
| Version 3 |                            47 |              50.3% |         38.2% |

Version 3 ignored eight repeated symbols in the references and 26 in the imports. Of those 26, 25 were instrumental. All 89 highlights still counted toward review effort. Across the four songs with omissions, simplified F1 on retained lines fell from 48.2% to 35.2% with shorter lyrics.

## Ten-song tuning baseline, 2026-12-22

All ten references have had a second review. We scored 17 saved imports with version 3 at the app threshold of 0.62. All succeeded. The complete inputs gave these pooled results:

| Chord rule | Right | Wrong | Missing | Extra | Sung F1 |
| ---------- | ----: | ----: | ------: | ----: | ------: |
| Simplified |   583 |    84 |     193 |    37 |   60.7% |
| Exact      |   467 |   200 |     201 |    37 |   45.4% |

Both scores skipped 29 reference symbols and one imported symbol across `9b8uaklHI0HX` and `DaYp6kvE9mGv`. Highlights covered 182 of 739 imported symbols (24.6%) and caught 53 of 121 wrong or extra simplified chords (43.8%).

Seven recordings had omissions. On the same 263 retained sung changes, the complete inputs yielded 139 correctly placed simplified chords out of 231 imported changes. The shorter inputs yielded 128 out of 477. Simplified F1 fell from 56.3% to 34.6%. Exact F1 fell from 41.8% to 25.7%.

The 17 jobs took 1,911 seconds of processing and 2,131 seconds elapsed in total. Estimated processing cost was $0.56. These recordings form the tuning set. Use fresh recordings to measure how well changes generalize.

## Recordings between semitones (#217), 2026-12-22

The old estimator measured fractions of a third of a semitone. The pitch shift read them as fractions of a semitone. After fixing the units, we compared the keys before and after aligning the corrected tracks to the original mix. The table shows semitones above the reviewed key.

| Tuning and chord selection | `UUQemVkVs0Ca` | `Rz8kumo1cC9R` |
| -------------------------- | -------------: | -------------: |
| Original import            |             +1 |             +1 |
| Units fixed, aligned       |             +1 |             +1 |
| Units fixed, unaligned     |              0 |             +1 |
| Longer window, aligned     |             +1 |             +1 |
| Longer window, unaligned   |              0 |              0 |
| Bass corrected too         |              0 |              0 |

With the default window, the two offsets were +47 and −50 cents. The second estimate put the recording at the midpoint, which rounds up. With an 8,192-sample window padded to 16,384 samples, the estimates were +47 and +49 cents. Aligning to the original mix moved both up again. Correcting the bass left both keys unchanged.

Generated chords exposed a rounding error at the midpoint. Librosa returns the lower edge of each one-cent interval, so a pitch exactly 50 cents sharp could read as +49. Centering the intervals on whole cents gave the expected semitone for all 312 generated chords across two octaves, including exact ties.

The pitch-shifted run used those centered intervals, with offsets of +48 and +49 cents for the pair and −3 to +13 cents for the other eight. All ten fresh imports matched the reviewed keys. We used complete lyrics, the same reviewed sheets and scoring version 3 throughout. These are sung F1 scores pooled from counts.

| Sheet or group | Simplified before | After | Exact before | After |
| -------------- | ----------------: | ----: | -----------: | ----: |
| `UUQemVkVs0Ca` |              0.0% | 73.9% |         0.0% | 69.6% |
| `Rz8kumo1cC9R` |              0.0% | 49.5% |         0.0% | 49.5% |
| Affected pair  |              0.0% | 57.3% |         0.0% | 55.9% |
| Other eight    |             67.9% | 66.3% |        50.7% | 49.6% |
| All ten        |             60.7% | 65.3% |        45.4% | 50.3% |

The pair gained 41 simplified hits and 40 exact hits. The other eight lost ten simplified hits and seven exact hits despite keeping their keys. The largest drop was on `rReT3wMydSmf`: 79.1% to 70.4% simplified and 46.5% to 39.6% exact. The ten jobs took 1,141 seconds of processing at an estimated $0.34, excluding diagnostic runs.

## Tuning the frequency analysis (#217), 2026-12-23

We ran the same ten complete inputs again with the same tuning estimator, reviewed keys and version 3 scoring. This time we adjusted the frequencies of the constant-Q transform (CQT) for the mix, instrumental and band, leaving the audio untouched. Both runs matched all ten keys and produced identical line times.

| Group         | Simplified, shifted audio | Simplified, tuned CQT | Exact, shifted audio | Exact, tuned CQT |
| ------------- | ------------------------: | --------------------: | -------------------: | ---------------: |
| Affected pair |                     57.3% |                 56.6% |                55.9% |            55.2% |
| Other eight   |                     66.3% |                 67.1% |                49.6% |            50.2% |
| All ten       |                     65.3% |                 65.9% |                50.3% |            50.8% |

`UUQemVkVs0Ca` stayed at 73.9% simplified and 69.6% exact. `Rz8kumo1cC9R` kept all 24 hits but added two sung changes, lowering both scores from 49.5% to 48.5%. The other eight gained six simplified hits and five exact hits. They remained below the original baseline of 67.9% and 50.7%.

Processing time fell from 208 to 198 seconds for the pair and from 933 to 877 seconds for the other eight. The total fell from 1,141 to 1,076 seconds ($0.34 to $0.32). We kept the tuned CQT. These are single runs on the tuning set; the size of the gains on fresh songs is unknown.

## Instrumental changes before placement changes (#219), 2026-12-23

All 17 jobs in `2026-12-23T10-24-28.229Z` saved beat and letter times ($0.54). On the ten complete inputs, replaying the bar rule on those beats reproduced every instrumental symbol in order. The table uses simplified version 3 counts. **Written** counts changes after the bar rule. **Heard** counts all decoded changes overlapping the same word gaps at the reviewed position. A zero can mean no gap there. Break numbers count the sung lines before the break.

| Sheet          | Passage  | Reviewed | Heard | Written | Missing |
| -------------- | -------- | -------: | ----: | ------: | ------: |
| `bB0NKlzuY6tc` | Intro    |        9 |     7 |       7 |       2 |
| `bB0NKlzuY6tc` | Break 24 |       11 |     0 |       0 |      11 |
| `UUQemVkVs0Ca` | Intro    |        2 |     0 |       0 |       2 |
| `UUQemVkVs0Ca` | Break 5  |       12 |     0 |       0 |      12 |
| `OjrfbVzess_1` | Intro    |       16 |    14 |       6 |      10 |
| `OjrfbVzess_1` | Break 15 |       31 |     7 |       6 |      25 |
| `rReT3wMydSmf` | Intro    |       17 |    13 |       8 |       9 |
| `rReT3wMydSmf` | Outro    |        2 |     0 |       0 |       2 |
| `xD6UeVo6tHdp` | Intro    |        3 |     3 |       2 |       1 |
| `9b8uaklHI0HX` | Break 24 |       17 |    17 |      17 |       0 |
| `9b8uaklHI0HX` | Outro    |        5 |     5 |       5 |       0 |
| `-8NEizVEEBgz` | Intro    |        2 |     3 |       3 |       0 |
| `-8NEizVEEBgz` | Break 8  |       10 |    10 |       8 |       3 |
| `BPxmB7N6730z` | Intro    |        7 |     1 |       1 |       6 |
| `BPxmB7N6730z` | Break 10 |       12 |    12 |       8 |       4 |
| `Rz8kumo1cC9R` | Intro    |        3 |     6 |       4 |       0 |

Of 87 missing changes, 27 were in four passages with no output at the reviewed position. In the other passages, removing bar selection alone cut misses from 60 to 40. Across the whole set that raised correct changes from 71 to 89, wrong from 1 to 3 and extra from 18 to 27. The remaining 40 misses include partial gaps and changes the decoder never picked. The references have no timestamps to separate those causes exactly.

Letter times exposed a 16.48-second gap inside the last word of line 24 on `bB0NKlzuY6tc`. On `UUQemVkVs0Ca`, 43 of 45 letters came before a 21.80-second gap on line 5. The old rule put 8 changes before that line. All 12 decoded changes belong after it. Its 2.16-second intro still falls below the four-second threshold. On `OjrfbVzess_1`, gaps of 7.12, 13.36 and 11.36 seconds all belong between lines 15 and 16. The word times found only the middle one.

## Instrumental changes after placement changes (#219), 2026-12-23

All 17 jobs in `2026-12-23T11-04-06.243Z` succeeded ($0.54). The ten complete inputs had identical references, beat choices, bar lines and word and letter times in both runs. The import now finds gaps between letters and keeps each decoded change whose beats fall in a passage. A held chord counts once even across several gaps at the same place in the sheet.

The table shows simplified version 3 instrumental counts and sung F1 before and after. Simplified instrumental edits fell from 106 to 56. Under exact scoring, right/wrong/missing/extra went from 62/10/87/19 to 95/26/38/16 and sung F1 rose from 50.8% to 51.3%.

| Sheet          | Right    | Wrong | Missing | Extra   | Sung F1       |
| -------------- | -------- | ----- | ------- | ------- | ------------- |
| `bB0NKlzuY6tc` | 7 → 16   | 0 → 0 | 13 → 4  | 0 → 2   | 76.6% → 79.2% |
| `UUQemVkVs0Ca` | 0 → 12   | 0 → 0 | 14 → 2  | 8 → 0   | 73.9% → 73.9% |
| `OjrfbVzess_1` | 12 → 28  | 0 → 0 | 35 → 19 | 0 → 1   | 58.1% → 58.3% |
| `rReT3wMydSmf` | 8 → 14   | 0 → 0 | 11 → 5  | 0 → 0   | 71.5% → 71.5% |
| `xD6UeVo6tHdp` | 2 → 3    | 0 → 0 | 1 → 0   | 1 → 1   | 95.2% → 95.2% |
| `9b8uaklHI0HX` | 22 → 22  | 0 → 0 | 0 → 0   | 0 → 0   | 86.0% → 86.0% |
| `-8NEizVEEBgz` | 9 → 11   | 0 → 0 | 3 → 1   | 3 → 2   | 65.9% → 67.4% |
| `BPxmB7N6730z` | 8 → 9    | 1 → 3 | 10 → 7  | 1 → 2   | 64.3% → 64.3% |
| `DaYp6kvE9mGv` | 0 → 0    | 0 → 0 | 0 → 0   | 2 → 1   | 52.6% → 52.6% |
| `Rz8kumo1cC9R` | 3 → 3    | 0 → 0 | 0 → 0   | 3 → 6   | 48.5% → 51.5% |
| All ten        | 71 → 118 | 1 → 3 | 87 → 38 | 18 → 15 | 65.9% → 66.6% |

Across the lines immediately before and after the six reviewed breaks, the import wrote 28 simplified changes, down from 45. Exact hits on the 38 reviewed changes fell from 25 to 22. Combined F1 rose from 60.2% to 66.7%. Each cell below gives hits / imported changes on that line.

| Sheet          | Break after line | Preceding line | Following line |
| -------------- | ---------------: | -------------- | -------------- |
| `bB0NKlzuY6tc` |               24 | 4/12 → 3/3     | 3/3 → 3/3      |
| `UUQemVkVs0Ca` |                5 | 2/4 → 2/4      | 1/1 → 1/1      |
| `OjrfbVzess_1` |               15 | 3/6 → 2/2      | 3/7 → 2/3      |
| `9b8uaklHI0HX` |               24 | 3/3 → 3/3      | 0/1 → 0/1      |
| `-8NEizVEEBgz` |                8 | 1/2 → 1/2      | 1/1 → 1/1      |
| `BPxmB7N6730z` |               10 | 1/1 → 1/1      | 3/4 → 3/4      |

The nine chords on one syllable of `bB0NKlzuY6tc` and the two stacks of four on `OjrfbVzess_1` disappeared. Each stack had included one match at the reviewed letter. Both songs gained an unreviewed one-chord outro. The misplaced passage on `UUQemVkVs0Ca` moved to the reviewed position. That leaves seven passages without a matching reference, up from six.

These are tuning results. Separately, across the seven inputs with missing repeats, simplified extra instrumental changes rose from 42 to 168. Gaps in the supplied lyrics can cover singing when a repeat is missing (#205).

## Scoring version 4 (#224), 2026-12-23

We rescored the saved run `2026-12-23T11-04-06.243Z` offline with versions 3 and 4. The imports and references are the same, and the original files are unchanged. Version 4 counts a held chord once across breaks and sections, and matches changes that landed just across a break. On the ten complete inputs, edits per 100 fell from 22.3 to 18.8 under simplified scoring and from 39.2 to 36.1 under exact scoring.

Simplified, complete lyrics:

| Sheet          | Right     | Wrong   | Missing   | Extra   | Sung F1        | Crossed |
| -------------- | --------- | ------- | --------- | ------- | -------------- | ------: |
| `bB0NKlzuY6tc` | 106 → 106 | 0 → 0   | 15 → 11   | 3 → 1   | 79.2% → 80.4%  |       1 |
| `UUQemVkVs0Ca` | 33 → 33   | 0 → 0   | 5 → 2     | 1 → 0   | 73.9% → 77.3%  |       2 |
| `OjrfbVzess_1` | 143 → 143 | 1 → 1   | 51 → 47   | 1 → 0   | 58.3% → 59.2%  |       1 |
| `rReT3wMydSmf` | 94 → 93   | 1 → 1   | 22 → 21   | 0 → 0   | 71.5% → 72.3%  |       1 |
| `xD6UeVo6tHdp` | 13 → 13   | 0 → 0   | 1 → 0     | 1 → 0   | 95.2% → 100.0% |       0 |
| `9b8uaklHI0HX` | 71 → 69   | 0 → 0   | 2 → 0     | 0 → 0   | 86.0% → 87.8%  |       0 |
| `-8NEizVEEBgz` | 50 → 47   | 1 → 0   | 5 → 5     | 4 → 6   | 67.4% → 65.1%  |       0 |
| `BPxmB7N6730z` | 76 → 75   | 10 → 10 | 25 → 22   | 4 → 3   | 64.3% → 65.5%  |       0 |
| `DaYp6kvE9mGv` | 66 → 67   | 2 → 2   | 10 → 7    | 7 → 6   | 52.6% → 53.3%  |       1 |
| `Rz8kumo1cC9R` | 44 → 47   | 5 → 2   | 8 → 2     | 7 → 6   | 51.5% → 53.2%  |       3 |
| All            | 696 → 693 | 20 → 16 | 144 → 117 | 28 → 22 | 66.6% → 67.7%  |       9 |

Exact, complete lyrics:

| Sheet          | Right     | Wrong     | Missing   | Extra   | Sung F1        | Crossed |
| -------------- | --------- | --------- | --------- | ------- | -------------- | ------: |
| `bB0NKlzuY6tc` | 92 → 92   | 14 → 14   | 15 → 11   | 3 → 1   | 70.8% → 72.0%  |       1 |
| `UUQemVkVs0Ca` | 28 → 28   | 5 → 5     | 5 → 2     | 1 → 0   | 69.6% → 72.7%  |       2 |
| `OjrfbVzess_1` | 112 → 113 | 32 → 31   | 51 → 47   | 1 → 0   | 43.2% → 43.8%  |       1 |
| `rReT3wMydSmf` | 59 → 59   | 36 → 35   | 30 → 29   | 0 → 0   | 40.6% → 41.1%  |       1 |
| `xD6UeVo6tHdp` | 13 → 13   | 0 → 0     | 1 → 0     | 1 → 0   | 95.2% → 100.0% |       0 |
| `9b8uaklHI0HX` | 71 → 69   | 0 → 0     | 2 → 0     | 0 → 0   | 86.0% → 87.8%  |       0 |
| `-8NEizVEEBgz` | 40 → 37   | 11 → 10   | 5 → 5     | 5 → 7   | 48.8% → 45.8%  |       0 |
| `BPxmB7N6730z` | 46 → 45   | 40 → 40   | 25 → 22   | 5 → 4   | 35.5% → 36.1%  |       0 |
| `DaYp6kvE9mGv` | 53 → 54   | 15 → 15   | 10 → 7    | 7 → 6   | 38.2% → 38.7%  |       1 |
| `Rz8kumo1cC9R` | 44 → 47   | 5 → 2     | 8 → 2     | 7 → 6   | 51.5% → 53.2%  |       3 |
| All            | 558 → 557 | 158 → 152 | 152 → 125 | 30 → 24 | 51.3% → 52.0%  |       9 |

Counting held chords once accounts for most of the change. It lowers the number of judged reference changes from 860 to 826 under simplified scoring, so compare the counts as well as the rates. On `-8NEizVEEBgz` it adds two extra changes. In two places the import leaves a held chord for a false one and then returns to it. The return now counts as extra too.

We checked all nine crossings against both sheets. The same nine cross under both rules.

| Sheet          | Changes                                    | Landed                          |
| -------------- | ------------------------------------------ | ------------------------------- |
| `bB0NKlzuY6tc` | Last change of line 24                     | At the start of the break       |
| `UUQemVkVs0Ca` | Both intro changes                         | On the first syllable of line 1 |
| `OjrfbVzess_1` | Last change of line 15                     | At the start of the break       |
| `rReT3wMydSmf` | First change of line 1                     | At the end of the intro         |
| `DaYp6kvE9mGv` | Last change of line 32                     | In an outro only the import has |
| `Rz8kumo1cC9R` | Last change of line 7, first two of line 8 | In a break only the import has  |

The crossings on `OjrfbVzess_1` and `rReT3wMydSmf` leave the number of simplified edits as it was. Each import had fewer chords in the passage than the reference, so a missing sung change became a missing instrumental one. Line 16 of `OjrfbVzess_1` opens on a chord held from the break and no longer has an error there.

The seven inputs with missing repeats are separate. Gaps in the supplied lyrics can cover singing there (#205), so a crossing says less.

Simplified, missing repeats:

| Sheet          | Right     | Wrong   | Missing | Extra     | Sung F1       | Crossed |
| -------------- | --------- | ------- | ------- | --------- | ------------- | ------: |
| `OjrfbVzess_1` | 78 → 81   | 6 → 5   | 23 → 20 | 65 → 62   | 42.6% → 41.7% |       4 |
| `rReT3wMydSmf` | 44 → 44   | 2 → 2   | 7 → 7   | 38 → 36   | 40.4% → 40.4% |       2 |
| `9b8uaklHI0HX` | 38 → 37   | 0 → 0   | 18 → 16 | 33 → 33   | 70.1% → 71.1% |       1 |
| `-8NEizVEEBgz` | 25 → 25   | 4 → 2   | 3 → 3   | 28 → 29   | 41.7% → 42.6% |       2 |
| `BPxmB7N6730z` | 39 → 39   | 6 → 6   | 23 → 21 | 47 → 46   | 53.3% → 53.8% |       0 |
| `DaYp6kvE9mGv` | 26 → 26   | 4 → 4   | 0 → 0   | 43 → 41   | 30.0% → 30.4% |       0 |
| `Rz8kumo1cC9R` | 34 → 35   | 3 → 1   | 2 → 0   | 22 → 23   | 53.3% → 55.6% |       0 |
| All            | 284 → 287 | 25 → 20 | 76 → 67 | 276 → 270 | 47.1% → 47.5% |       9 |

Exact, missing repeats:

| Sheet          | Right     | Wrong   | Missing | Extra     | Sung F1       | Crossed |
| -------------- | --------- | ------- | ------- | --------- | ------------- | ------: |
| `OjrfbVzess_1` | 62 → 62   | 22 → 22 | 23 → 22 | 65 → 64   | 31.2% → 30.2% |       0 |
| `rReT3wMydSmf` | 27 → 27   | 27 → 27 | 7 → 7   | 30 → 28   | 21.6% → 21.6% |       2 |
| `9b8uaklHI0HX` | 38 → 37   | 0 → 0   | 18 → 16 | 33 → 33   | 70.1% → 71.1% |       1 |
| `-8NEizVEEBgz` | 20 → 20   | 9 → 7   | 3 → 3   | 29 → 30   | 33.3% → 34.0% |       0 |
| `BPxmB7N6730z` | 23 → 23   | 22 → 22 | 23 → 21 | 48 → 47   | 28.3% → 28.6% |       0 |
| `DaYp6kvE9mGv` | 22 → 22   | 8 → 8   | 0 → 0   | 43 → 41   | 25.0% → 25.3% |       0 |
| `Rz8kumo1cC9R` | 34 → 35   | 3 → 1   | 2 → 0   | 22 → 23   | 53.3% → 55.6% |       0 |
| All            | 226 → 226 | 91 → 87 | 76 → 69 | 270 → 266 | 35.9% → 36.1% |       3 |

## Missing repeats restored, 2026-12-24

The import now adds repeats the lyrics leave out ([#205](audio-import-repeats.md)). We ran the same ten songs through the changed job (`2026-12-24T19-43-47.713Z`) and compared them with `2026-12-23T11-04-06.243Z`, both under scoring version 4. All 17 jobs succeeded in 1,872 seconds ($0.55). Every sheet matched the flexible passage trial.

| Scores on supplied lines      | Before | After |
| ----------------------------- | -----: | ----: |
| Complete, simplified F1       |  67.7% | 67.7% |
| Complete, exact F1            |  52.0% | 52.0% |
| Shorter, simplified F1        |  47.5% | 62.8% |
| Shorter, exact F1             |  36.1% | 49.0% |
| Shorter, simplified edits/100 |   95.5 |  42.5 |
| Shorter, exact edits/100      |  110.5 |  56.0 |

No complete input gained a line. On the seven shorter inputs the import restored 66 of 94 lines in the right gap, with 16 extra. In the finished lyrics, 82 of the 94 lines are back and none is extra. Time per job rose by about 2%. The matcher was tuned on these songs, so this says little about new ones.
