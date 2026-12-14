# Audio import spike (M9)

Can open models put chords on the right syllables of Swiss German lyrics, given an mp3 and the lyrics? This spike ran the photo test set's ten songs (#191) through a pipeline on a rented GPU, and the owner judged the results by ear and eye. The plan is in `openspec/changes/audio-import-spike`. The recordings and lyrics are under copyright, so this page names songs only by sheet id, as the photo benchmark does. The audio is in `sheetlibrary-dataset`; the results were sent to the owner as files.

## Verdict

- **Go, with an editor that offers the other likely chords.** On sung lines, about 5 in 6 chords come out right, and the right chord is among the model's top 2 guesses near that place 93% of the time, and among its top 3 95% of the time. So #94 should keep the top chords at each place and let the user try them in the editor, rather than chase the last points of accuracy.
- **The lyrics make the words easy.** With the lyrics given, the words, lines and sections are right by construction. The work is in finding when each word is sung, and in the chords.
- **Finding when each word is sung works.** MMS lines Swiss German lyrics up with the singing well, although it was never trained on Swiss German. It fails where the lyrics leave out a repeat that the recording sings: the line then seems to be sung over 10 to 100 seconds, and chords pile up on one syllable.
- **The chord model is the limit.** ChordMini, the best open chord model found, gets about 80% right on its own benchmark, and about the same here. The steps around it now lose almost nothing.
- **Correct the tuning.** Four of the ten recordings are almost exactly half a semitone sharp. The chord model then hears the key above in one part of the song and the key below in another. Measuring the tuning and shifting the audio back fixed the two worst songs.
- **Claude is optional.** Given the model's top guesses, Claude gets a few more chords right (91% against 86%, allowing a chord to sit a word off), but moves chords: in one song it put nearly every chord a word late. Restricted to picking from the top guesses without moving chords, it changed almost nothing.
- **Cost is not a blocker.** About 3 to 6 minutes of GPU time per song, 5 to 10 cents. Claude adds 7 to 66 cents and up to 4½ minutes.

## Results

The final pipeline (round 3). "Close" counts a sheet chord on a sung line as right if the same chord sounds at most 8 letters from where the sheet has it; "loose" allows 16 letters, about a word. Chords are compared as major or minor triads, so G7 matches G. The sheets have no chords on parts without singing, so those aren't counted.

| Sheet          | Length | Tuning | Sheet chords | Round 2 with Claude | Round 3, close / loose | Round 3 with Claude, close / loose | GPU   | GPU cost  | Claude | Claude cost |
| -------------- | ------ | ------ | ------------ | ------------------- | ---------------------- | ---------------------------------- | ----- | --------- | ------ | ----------- |
| `Rz8kumo1cC9R` | 114 s  | +0.46  | 87           | 78%                 | 93% / 94%              | 99% / 100%                         | 239 s | $0.07     | 88 s   | $0.24       |
| `BPxmB7N6730z` | 134 s  | +0.48  | 65           | 91%                 | 72% / 72%              | 82% / 85%                          | 261 s | $0.08     | 251 s  | $0.63       |
| `9b8uaklHI0HX` | 193 s  | +0.19  | 17           | 71%                 | 82% / 82%              | 71% / 82%                          | 343 s | $0.10     | 112 s  | $0.32       |
| `rReT3wMydSmf` | 141 s  | +0.42  | 74           | 96%                 | 88% / 88%              | 96% / 96%                          | 282 s | $0.09     | 101 s  | $0.28       |
| `DaYp6kvE9mGv` | 111 s  | −0.03  | 54           | 74%                 | 63% / 67%              | 56% / 76%                          | 252 s | $0.08     | 228 s  | $0.57       |
| `xD6UeVo6tHdp` | 44 s   | −0.03  | 11           | 100%                | 91% / 91%              | 100% / 100%                        | 175 s | $0.05     | 28 s   | $0.07       |
| `bB0NKlzuY6tc` | 169 s  | +0.11  | 81           | 60%                 | 91% / 98%              | 60% / 86%                          | 324 s | $0.10     | 165 s  | $0.46       |
| `UUQemVkVs0Ca` | 67 s   | +0.45  | 40           | 80%                 | 78% / 80%              | 95% / 100%                         | 196 s | $0.06     | 69 s   | $0.19       |
| `OjrfbVzess_1` | 204 s  | +0.08  | 60           | 82%                 | 83% / 88%              | 80% / 90%                          | 339 s | $0.10     | 262 s  | $0.66       |
| `-8NEizVEEBgz` | 96 s   | +0.07  | 20           | 80%                 | 90% / 90%              | 100% / 100%                        | 238 s | $0.07     | 118 s  | $0.29       |
| **All**        |        |        | **509**      | **80%**             | **83% / 86%**          | **82% / 91%**                      |       | **$0.81** |        | **$3.74**   |

Tuning is in semitones above standard pitch. GPU time adds up the steps of the final pipeline, as measured in the container, without cold starts; most of it is the vocal split. GPU cost is at Modal's L4 rate of $1.06 an hour, plus the tuning step on CPU. Claude cost is at list prices.

`BPxmB7N6730z` got worse in round 3: its recording sits exactly halfway between two semitones, so the tuning shift can go either way. `DaYp6kvE9mGv` is the weakest song throughout; its first refrain is sung without accompaniment.

Where the chord is wrong, it is most often a chord a fifth off (G instead of C), then the major and minor chords that share two notes (C and Am, C and Em).

The owner reviewed three rounds by ear, with each result next to the sheet moved to the recording's key:

- **Round 1:** "pretty much all over the place": many chords where the sheet has none, and some wrong ones.
- **Round 2:** "a lot better than before"; chords still wrong now and then, and a few syllables off. A chord a syllable off is easy to fix; a wrong chord matters more.
- **Round 3:** good enough for a spike. Some chords stay wrong, so the user needs a quick way to try the other likely chords.

The owner gave these verdicts for all songs together, not per song. Whether a recording differs from its sheet beyond the key was not recorded, so some "wrong" chords may be the recording playing something else.

## The pipeline

Each step is a script on a serverless GPU at Modal, one song per call.

| Step                 | Model or tool                                                                                | What it gives                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Split off the vocals | BS-RoFormer (`model_bs_roformer_ep_317_sdr_12.9755`) in audio-separator 0.49.1               | the vocals and the instrumental                                                   |
| Split the band       | Demucs `htdemucs_ft` in audio-separator                                                      | bass, drums, other and vocals                                                     |
| Tuning               | librosa 0.10.1, `estimate_tuning`, then `pitch_shift`                                        | the mix, the instrumental and bass plus other, shifted to standard pitch          |
| Words                | MMS forced aligner (`MMS_FA`, torchaudio 2.7.1) on the vocals, 20 s windows with 2 s context | when each letter of the lyrics is sung                                            |
| Beats                | beat-this 1.1.0 (`final0`, no DBN)                                                           | beats and bar lines                                                               |
| Chords               | ChordMini (`btc_model_best.pth`, MIT) on each of the three tuned tracks                      | the probability of 170 chords every 0.09 s                                        |
| Pick the chords      | plain code                                                                                   | one chord per beat, with the top 3 guesses kept                                   |
| Place them           | plain code, pyphen `de_CH`                                                                   | a chord sheet in the photo answer format, read by the same parser as photo import |
| Clean up (optional)  | Claude Opus 5.5, effort medium, no tools                                                     | the same sheet with some chords changed or moved                                  |

**Picking the chords.** The three tracks' chord probabilities are averaged, folded into major, minor and seventh chords on 12 roots plus no chord, and averaged over each beat. A chord built on the bass note gets a bonus, and chords in the song's key are favoured but not required. A Viterbi pass then picks the chord sequence: each change costs, less on the first beat of a bar, and a chord lasting a single beat costs extra. Each line is also averaged with the same line in the other repeats of its part, lined up word by word, half and half. The settings are the same for all songs.

**Placing them.** A chord goes on the syllable sung when it starts, up to 0.15 s early. In a gap within a line it goes on the next word; at the end of a line, on the next line if that starts within 1.5 beats, else after the last word. Where nobody sings for over 4 seconds, the chords go on a line of their own, one per bar, with an exact repeat written once as `x2`. A word more than 4 seconds after its last sung letter counts as not sung, which stops most pile-ups where the lyrics leave out a repeat. Chord names are spelled with flats in flat keys.

## What each round changed

| Round | Change                                                                                                                          | Close (of 509)  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1     | BTC (2019, 170 chords) every 0.09 s, snapped to beats                                                                           | not measured¹   |
| 2     | ChordMini; chords per beat with a cost per change; major, minor and seventh only; parts without singing one chord per bar       | 77%             |
| 2     | Claude given the top chords per beat, the key and the bars                                                                      | 80%             |
| 3     | Tuning corrected; the instrumental and the track without vocals and drums as extra listeners; bass note bonus; repeats averaged | 83%             |
| 3     | Claude as in round 2                                                                                                            | 82% (loose 91%) |

¹ Round 1 had 20–30% of its chords shorter than a beat and up to 62% of its chords on lines without singing. Counted as wrong, missing or extra chords on sung lines, Claude's round 1 had 368 and round 2 with Claude 151.

What each part of round 3 was worth, on its own:

- **Tuning:** the big one. `Rz8kumo1cC9R` went from 74% to 93% and `UUQemVkVs0Ca` from 65% to 78–88%. Before the correction, the extra tracks made things worse, because they were heard a semitone away from the mix.
- **Extra tracks:** about 1.5 points, once tuned.
- **Bass note:** about 1.5 points. It costs a little on chords with another bass note: of the 42 sheet chords like C/E or D/F#, 2 more come out wrong, against 11 more right elsewhere.
- **Averaging repeats:** no measurable gain. It needs care: a repeat sung without accompaniment, or one whose words were placed wrong, spreads its mistakes to the others, so those are left out.
- **Claude restricted to the top guesses:** 0–12 chords changed per song, no gain.
- **Reading each beat a little later, or only its second half:** within 1 point either way, so not used.

About 70 settings were tried on the same ten songs, so differences of a point or two are noise. The tuning gain is not.

## How it was run

- The GPU steps ran on Modal, an L4 with 4 CPU cores and 16 GB, at $1.06 an hour. All rounds together measured about $1 of GPU time, plus cold starts and image builds.
- Claude ran in headless mode (`claude -p`) with the prompt as the whole system prompt and no tools, on the subscription.
- The vocal split took about 1.3 times the length of the song, because audio-separator's default overlap is high. A lower overlap would be faster; it wasn't tried.
- A second aligner, a German wav2vec2 model (`jonatasgrosman/wav2vec2-large-xlsr-53-german`), was compared with MMS. They agreed within 0.25 s on 79–97% of words on five songs and much less on the rest; the owner listened and found MMS followed the singing better.
- Each result was shown as chords above the lyrics next to the sheet, which was moved to the recording's key, with the recording to play line by line.
- The numbers were measured with the sheet's chords timed by the word alignment, so a chord counts wherever its letter is sung.

## For the next changes

- **#94, audio import:**
  - Build on the round 3 pipeline: vocal split, band split, tuning, MMS, beat-this, ChordMini on three tracks, chords per beat, placement as above. Claude cleanup can come later, behind a setting, if users want it.
  - Keep the top 3 chords per beat with their probabilities. After import, the editor should offer the other likely chords at each chord, so most mistakes are one tap to fix.
  - Show where the lyrics probably leave out a repeat: a line that seems sung over more than about 15 seconds. The user can add the repeat and import again.
  - It's a job of several minutes: upload, wait with progress, then the sheet.
  - Check the licences of the model weights before shipping. ChordMini and Demucs are MIT. The MMS weights are published under CC BY-NC 4.0, which forbids commercial use. The BS-RoFormer checkpoint and the beat-this weights need checking.
  - Chords with another bass note, such as C/E, never come out: the chord model has no such chords. The bass track could add them after the chord is picked.
- **Lyrics that leave out repeats:** worth its own issue. It's where the alignment, and so the chords, go wrong most.
- **Better chords later:** averaging ChordMini's second model and the 2019 BTC with the current one is cheap to try. A hosted service such as Music.ai is the other option; it publishes no accuracy, so it would need the same ten songs, and sending the recordings to a third party is the owner's call.
- **#203, lyrics optional:** Whisper doesn't write Swiss German, so this needs another way to get the words.
