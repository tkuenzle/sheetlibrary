# Can a recording fill in missing repeats? (#205)

**[Matching passages](#matching-passages) with flexible timing recovered 66 of 94 lines in the reviewed gaps**, up from 38 with single lines. Four of seven shortened inputs produced the same sheet and line times as the complete input. All ten complete imports stayed unchanged. The method still missed every changed line.

**[Voxtral Mini on isolated vocals](#does-isolating-the-voice-help-a-multimodal-model) recovered one changed line that passage matching missed.** It also added 87 unwanted lines across seven songs. The import uses the passage matcher. Changed words are left to #228.

These measurements use ten tuning songs. A second listen found one more word change and one uncertain repeat position. Neither changes which method recovered the most lines. The first comparison below covers the original four methods.

## What we tried

We ran all four methods on ten complete inputs and seven shortened ones. Each method saw only its own lyrics and the audio. The review and omission list were used for scoring. The current importer reproduced all 17 answer texts and line times from the [saved benchmark](audio-benchmark.md#repeat-experiment-205).

- **Guided recognition** looked for each line in NeMo's scores throughout the song. On extra passes it allowed small word edits supported by the transcript, favoring spellings in the input.
- **Vocal matching** compared the sound of each timed line with the rest of the vocal track at the same speed. It copied the supplied words.
- **Free transcription** decoded the most likely NeMo tokens without lyrics, matched stretches of that transcript to supplied lines and used the decoded words on extra passes.

All three chose a sequence of non-overlapping matches, favoring the supplied lines in order. An extra line cost 0.55 on each method's own similarity scale. We kept the settings fixed across songs. NeMo timed the expanded lyrics again before the importer chose and placed chords.

## Lines and words

Of the 94 omitted lines, 88 occur verbatim elsewhere in the input. Six change a few words. A recovered line must fit the reviewed position and pass the [text comparison](audio-benchmark.md#repeat-experiment-205). It can still have word errors.

| Method             | Verbatim recovered / 88 | Varied recovered / 6 | Missing | Extra on short inputs | Extra on complete inputs |
| ------------------ | ----------------------: | -------------------: | ------: | --------------------: | -----------------------: |
| Current            |                       0 |                    0 |      94 |                     0 |                        0 |
| Guided             |                      17 |                    0 |      77 |                    37 |                       12 |
| Vocal matching     |                      38 |                    0 |      56 |                     9 |                        6 |
| Free transcription |                      10 |                    2 |      82 |                    14 |                        1 |

On recovered verbatim lines, guided recognition had 0 word errors in 86 reviewed words, vocal matching 0 in 233 and free transcription 42 in 54. Only free transcription matched any varied lines. It made six errors in five reviewed words there. Insertions can take the count above the number of words.

## Listening review

The reviewer confirmed all six varied lines and 11 of the 13 repeat passages. The other two verdicts were a correction and an uncertain position. The notes stay with the private runs. The tables preserve the original scores.

- **Changed word:** On `BPxmB7N6730z`, line 18 starts with a different word. That word is absent from the shorter input. Applying the correction in memory moves one missed line from verbatim to varied (87 and seven respectively). All three methods missed it. The matched lines stayed the same.
- **Uncertain position:** On `OjrfbVzess_1`, playback started in an instrumental break. The cue for line 16 starts at 1:23.92, but 25 of its 29 letters start at or after 1:50.28. The timing is suspect. Excluding this entire 22-line passage leaves 72 omitted lines. Vocal matching still leads with 24 recovered, followed by guided recognition with 13 and free transcription with 12.
- **Identical passes:** On `9b8uaklHI0HX`, the reviewer confirmed the eight lines after line 8. Vocal matching added five after line 24. The scorer counts five extra and eight missing even though several passes have identical words.

## Chords

Each cell gives simplified / exact chord F1 for the right chord at the reviewed letter. Scores on supplied lines exclude the added lines. Recovered lines differ across methods, so their percentages alone cannot rank the methods. The last column gives simplified hits on recovered lines.

| Method             | Complete inputs | Supplied lines on short inputs | Recovered lines | Hits / reviewed changes |
| ------------------ | --------------: | -----------------------------: | --------------: | ----------------------: |
| Current            |   67.4% / 51.9% |                  47.4% / 36.2% |               — |                       — |
| Guided             |   65.6% / 51.2% |                  53.3% / 41.7% |   32.3% / 26.2% |                 21 / 57 |
| Vocal matching     |   67.2% / 51.8% |                  58.1% / 45.7% |   40.9% / 28.8% |                64 / 140 |
| Free transcription |   67.4% / 51.9% |                  55.1% / 41.6% |   44.4% / 22.2% |                 16 / 39 |

Most of the gain on supplied lines came from fewer misplaced changes. Vocal matching reduced imported changes there from 357 to 257 while hits rose from 146 to 150, against 259 reviewed changes. These scores cover sung lines alone. The usual full-song benchmark also matches changes across instrumental boundaries.

## Time and cost

The ten successful jobs used 1,281 seconds of processing on Modal, about $0.38 at the benchmark rates. They shared 1,013 seconds of audio analysis. The table estimates work after that analysis across all 17 inputs. Each method includes the original alignment even where the job reused it. The estimates overlap. They exclude startup, transfers and a failed pilot.

| Method             | Seconds | Estimated cost |
| ------------------ | ------: | -------------: |
| Current            |    54.8 |         $0.016 |
| Guided             |   132.9 |         $0.039 |
| Vocal matching     |    64.0 |         $0.019 |
| Free transcription |    67.0 |         $0.020 |

## Matching passages

The follow-up keeps the supplied words and looks for another performance of two or more consecutive lines. It uses the same Spleeter vocals and NeMo alignment as the first experiment. The complete input, the omitted positions and their times stay out of the search on shortened lyrics.

1. **Choose examples.** Use the shorter, well-timed lines as examples and reserve their time in the recording. When a section starts regularly but its ending stretches over a long interval, estimate the remaining line times from the median spacing between starts. Require vocal energy in at least half of each estimated line.
2. **Search at two speeds.** The fixed-speed trial slides each example across the vocals. The flexible trial uses subsequence dynamic time warping. It can pair one frame with two in either direction and charges for each change of speed. A match can last 70% to 140% of the example’s duration.
3. **Join consecutive matches.** Keep lines from the same supplied section, in order and close in time. Each line contributes its similarity minus 0.43. Starting a passage costs 0.18. Keep positive-scoring passages and choose a set that does not overlap. Reserve enough singing time for any supplied lines whose timing was unreliable. Prefer a section boundary when the estimated insertion falls within one line of it.
4. **Retime the expanded lyrics.** Use NeMo on the whole text again and place chords as before. This experiment copies the original words. It cannot introduce a new word.

Both passage trials share the timing estimates, grouping rules and 0.40 candidate threshold. Comparing them isolates the effect of time warping. Comparing either one with the original line matcher also includes the other changes. We tuned the rules on these same recordings.

### Results on 24 December 2026

Run `2026-12-24T06-00-32.098Z` covered all 17 inputs. All 68 readings from the first comparison reproduced their sheet text, added positions and line times. [Offline scoring](audio-benchmark.md#repeat-experiment-205) reproduced all 102 readings.

| Vocal search         | Lines in reviewed gaps / 94 | Whole / partial / missed passages | Extra in other gaps | Extra on complete inputs | Missing / extra in final text |
| -------------------- | --------------------------: | --------------------------------: | ------------------: | -----------------------: | ----------------------------: |
| Single lines         |                          38 |                         1 / 6 / 6 |                   9 |                        6 |                        51 / 4 |
| Fixed-speed passages |                          54 |                         2 / 7 / 4 |                  12 |                        0 |                        28 / 0 |
| Flexible passages    |                          66 |                         7 / 3 / 3 |                  16 |                        0 |                        12 / 0 |

**Why 66 lines in place but 82 restored in the final text?** All 82 inserted lines fit the complete words in order. The strict score also asks which copy came from the supplied lyrics. It charges eight additions on `9b8uaklHI0HX` and four each on `DaYp6kvE9mGv` and `BPxmB7N6730z` to different gaps. On the first two songs the entire resulting sheet and line times matched the complete import. On the third, eight lines were still missing. Matching the final words alone cannot confirm the timing of each pass.

The fixed-speed and flexible trials had zero word errors in 305 and 372 words respectively on strict matches. Applying the listener’s correction in memory left the flexible trial at 66 matches, all verbatim. The final text still lacked 12 lines: five verbatim and seven varied. Excluding the uncertain 22-line passage left **45 of 72** strict matches, up from 24 with single lines.

| Vocal search         | Supplied lines on shortened inputs, simplified / exact F1 | Recovered lines, simplified / exact F1 | Simplified hits / reviewed changes on recovered lines | Seconds after shared analysis | Estimated cost |
| -------------------- | --------------------------------------------------------: | -------------------------------------: | ----------------------------------------------------: | ----------------------------: | -------------: |
| Single lines         |                                             58.1% / 45.7% |                          40.9% / 28.8% |                                              64 / 140 |                          63.9 |         $0.019 |
| Fixed-speed passages |                                             60.8% / 46.8% |                          53.7% / 39.3% |                                             108 / 192 |                          58.2 |         $0.017 |
| Flexible passages    |                                             62.4% / 48.7% |                          57.3% / 40.5% |                                             130 / 232 |                          57.4 |         $0.017 |

The main gain on supplied lines was fewer misplaced chords. With flexible timing, simplified hits went from 150 to 151 while imported changes fell from 257 to 225. The recovered lines differ between methods. The ten jobs took 1,358 seconds including 1,024 shared seconds, about $0.40 in processing. A separate CPU pass to extract tuning features took 213 seconds (about $0.02). These estimates exclude startup and transfers.

### Where it still fails

- **Section breaks matter.** In an offline check we removed section starts while keeping the same words, timing and vocal features. Flexible matching fell to 42 strict matches with 28 extra lines on shortened inputs. Three lines were added to complete inputs. A blank line can supply a section break without a heading.
- **Timing can drift again.** Comparing the flexible matcher’s proposed starts with the final NeMo starts, 76 of 82 were within a second. One shifted by 26 seconds at the uncertain instrumental break. This measures agreement between the two steps, not accuracy by ear.
- **Changed endings are easy to miss.** The method needs neighboring matches and copies words. A lone repeated line or a changed phrase can drop out. Even when another identical line fits, the recording may use a different first word.

**The import now uses flexible matching when the lyrics have at least two sections.** Its 16 strict extras exceeded the limit of nine we had proposed. They were copies placed between other passes with the same words, so the finished lyrics had no extra lines. That matters more to the person importing than which copy they typed. Lyrics without section breaks stay as they are, because that is where complete lyrics gained lines. All ten songs were used for tuning. In two test imports with new songs, the import added extra lines (#230).

## Can we tell when the singer changes a word?

We gave each detector a head start: the times of both performances from the complete import. Each of the 94 omitted lines was paired with the closest supplied wording in the same song. The recording and the two time intervals went to the detector. The words, the omission list and the listener’s correction stayed local. This isolates detection from the problem of finding a missing line.

The [paired comparison](audio-benchmark.md#compare-known-pairs) used all seven changes and 87 unchanged repeats. Six changes were in short endings. The seventh changed just the first word of a ten-word line. All seven came from two songs.

We compared duration, the sound of the isolated vocals, German NeMo word fragments and [XLSR-53 phones](https://huggingface.co/facebook/wav2vec2-xlsr-53-espeak-cv-ft). The last two models give a distribution of likely sounds or fragments at each step. We removed blanks, collapsed repeated labels, then aligned the two sequences. Similar distributions cost less than different ones. A missing or added item costs one. We divided total cost by the longer sequence length.

For each song, we flagged a line when its difference exceeded the 95th percentile of unchanged pairs in the other six songs. We also tried the maximum from those songs as a stricter cutoff.

| Whole-line comparison | Detected / 7 | False alarms / 87 | Detected at stricter cutoff | False alarms at stricter cutoff |
| --------------------- | -----------: | ----------------: | --------------------------: | ------------------------------: |
| Duration alone        |            0 |                 4 |                           0 |                               1 |
| Vocal sound           |            3 |                 8 |                           1 |                               3 |
| NeMo                  |            0 |                 5 |                           0 |                               1 |
| XLSR-53               |            1 |                 4 |                           0 |                               1 |

The three vocal detections were all on `BPxmB7N6730z`. Seven of the eight false alarms came from a single other recording. XLSR-53 caught one change on `-8NEizVEEBgz`. All four comparisons missed the first-word correction. Excluding the uncertain 22-line passage left the vocal comparison with two detections and eight false alarms, and XLSR-53 with one detection and three false alarms.

### Would a shorter comparison catch a single word?

In a second run we took the largest local difference along each alignment. We used half a second of vocal frames, three NeMo fragments or four XLSR-53 phones. The last two windows vary in duration. We kept the same rule for setting cutoffs.

| Short stretch | Detected / 7 | False alarms / 87 | Detected at stricter cutoff | False alarms at stricter cutoff |
| ------------- | -----------: | ----------------: | --------------------------: | ------------------------------: |
| Vocal sound   |            0 |                 4 |                           0 |                               0 |
| NeMo          |            0 |                 0 |                           0 |                               0 |
| XLSR-53       |            2 |                 5 |                           0 |                               2 |

XLSR-53 caught one changed ending in each song. It still missed the first-word correction. No method separated all seven changes cleanly. Even choosing a single cutoff after seeing the answers, the best of these scores would flag at least 30 unchanged lines to catch all seven changes. The two runs used 651 seconds of processing in total, about $0.19 excluding startup, image build and transfers.

**Do not rely on these scores to decide which repeats to transcribe.** A missed change would never reach the recognizer. These seven examples are too few to set a production threshold.

## Does isolating the voice help a multimodal model?

We [tested the same audio twice](audio-benchmark.md#compare-transcription-on-the-mix-and-vocals): once with the backing music and once with just the vocals from Spleeter. We ran [Voxtral Mini 3B](https://huggingface.co/mistralai/Voxtral-Mini-3B-2507), [Qwen3-ASR 1.7B](https://huggingface.co/Qwen/Qwen3-ASR-1.7B) and [Whisper large-v2](https://huggingface.co/openai/whisper-large-v2) on the existing private benchmark infrastructure.

### Known repeats

The 94 pairs used 41 supplied performances and 94 repeats. We added 120 ms of context on each side. Each model transcribed each clip independently. Whisper and Qwen used German as the language. We asked Voxtral to keep Swiss German wording. In two more trials Voxtral heard both clips together. We asked it to say `SAME` or write out the second line. Only the guided prompt included the first line’s wording.

Copying the supplied line every time makes just nine word errors in 546 words (1.6%). It gets all seven changed lines wrong. We therefore count exact changed lines separately and check how often a method spoils the 87 unchanged lines. We ignore case and punctuation but keep dialect spellings distinct.

| Method                     | Changed lines flagged / 7 | Changed lines correct / 7 | Unchanged lines wrong / 87 | Word errors / 546 |
| -------------------------- | ------------------------: | ------------------------: | -------------------------: | ----------------: |
| Copy                       |                         0 |                         0 |                          0 |                 9 |
| Whisper, mix               |                         7 |                         0 |                         87 |               499 |
| Whisper, vocals            |                         7 |                         0 |                         87 |               535 |
| Qwen, mix                  |                         7 |                         0 |                         87 |               469 |
| Qwen, vocals               |                         7 |                         0 |                         87 |               492 |
| Voxtral, mix               |                         7 |                         0 |                         87 |               794 |
| Voxtral, vocals            |                         7 |                         0 |                         87 |               740 |
| Voxtral, two clips, mix    |                         4 |                         0 |                         29 |               166 |
| Voxtral, two clips, vocals |                         1 |                         0 |                         28 |               144 |
| Voxtral, guided, mix       |                         3 |                         0 |                         27 |                73 |
| Voxtral, guided, vocals    |                         0 |                         0 |                         25 |                69 |

Independent transcripts differed on 85 to 87 of the 87 unchanged pairs. Each model made at least one word error on every repeat. Extra words count, so errors can exceed the reference word count. The best independent result here was Qwen on the mix (85.9% word error rate). These clips had known boundaries and little context. This does not measure full-song transcription without lyrics.

With the supplied line and isolated vocals, Voxtral copied the original wording on all seven changes. On the mix it proposed edits on all three changed lines in `-8NEizVEEBgz` and none of the four in `BPxmB7N6730z`. None of the proposals reproduced the changed line.

### The first-word correction

In the pilot all three models independently wrote the corrected first word on both tracks. None began any of the other 15 clips in that song with it. Only Whisper and Qwen on isolated vocals also got the source’s first word right. When we gave Voxtral the source wording, it kept that wording on all four changed lines in the pilot.

That suggested a narrower test. Start with a copy and only replace its first or last word if two models recognize that word correctly in the supplied performance and agree on the replacement in the repeat. This cannot handle dropped words or changes in the middle. We chose the rule after hearing the pilot, so its success on that example needs a separate check on fresh songs. The passage matcher also missed that occurrence: the nearest copy of the source wording began 7.32 seconds away.

On isolated vocals this rule fixed the first word and made no other edits (eight word errors). On the mix it made one incorrect edit and fixed nothing (ten errors). The only success used the pilot’s known clip times. We have no evidence yet that the rule works on a new song.

### Whole songs

Voxtral heard the recording with the shortened lyrics and estimated line starts from flexible passage matching. It had no complete-import timings in this prompt. We allowed up to 1,024 output tokens. We ran NeMo and chord placement on each transcript. We checked how many lines matched in order and how many also started within a second of the complete import. The latter measures agreement with the existing alignment, including its timing errors.

| Method            | Complete songs / 7 | Missing lines / 186 | Extra lines | Supplied lines lost / 92 | Words and start matched / 186 | Word errors / 1,140 |
| ----------------- | -----------------: | ------------------: | ----------: | -----------------------: | ----------------------------: | ------------------: |
| Short input       |                  0 |                  94 |           0 |                        0 |                            79 |                 546 |
| Flexible passages |                  4 |                  12 |           0 |                        0 |                           172 |                  74 |
| Voxtral, mix      |                  0 |                  39 |         187 |                        1 |                           111 |               1,200 |
| Voxtral, vocals   |                  2 |                  33 |          87 |                        1 |                           141 |                 494 |

All 14 Voxtral transcripts aligned. **Voxtral recovered the corrected ten-word line in full on the whole vocal track**, with the same start as the complete import. Neither track recovered any of the six other changed lines. Both songs that Voxtral reproduced in full had unchanged repeats.

One song accounted for 78 of the 87 extra lines on vocals. Voxtral wrote 97 lines against 32 reviewed lines. Its most frequent line occurred 22 times, while the most frequent reviewed line occurred six times. Even without that song, the vocal trial missed 20 lines and added nine. On both tracks, one supplied line was lost. These outputs cannot safely replace the supplied lyrics.

The seven jobs used 2,211 seconds of processing, about $0.65 at the benchmark rates, excluding image builds, startup and transfers. The three models used 754 seconds for Voxtral, 296 for Whisper and 191 for Qwen. Voxtral handled more prompts and the whole songs. The remaining time includes separation, beat and chord analysis, alignment and placement.

## What to try next

- **#230:** Find out why new songs get extra lines and stop them, even if fewer repeats come back.
- **#228:** Correct the copies where the singer changes the words. Test whether longer stretches of isolated vocals, or a text model comparing the transcripts of both passes, can suggest the change. Check each suggestion against unchanged repeats before editing a copy.
- **#203:** The raw NeMo transcript made 1,334 word errors against 1,466 reviewed words (91.0%). Compare full-song transcription separately. The single-line clips cover different words and the whole-song Voxtral prompt already contained lyrics.
