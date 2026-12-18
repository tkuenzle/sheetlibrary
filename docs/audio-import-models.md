# Audio import models (M9)

Which models can audio import (#94) use if it becomes commercial? The audio import spike (`docs/audio-import-spike.md`) built its round 3 pipeline from models that may not allow that. This spike (#209) looks for replacements that keep its results. The plan is in `openspec/changes/archive/2026-12-18-audio-import-models`. As in the first spike, songs are named only by sheet id.

## Decision for #94

On 2026-12-17 the owner accepted **Spleeter 4stems + NeMo** after comparing NeMo and MMS with the recordings. Use Spleeter's vocals for NVIDIA's German Conformer with the NeMo Forced Aligner. Keep beat-this for beats and ChordMini for chords. MMS was only a comparison.

This is a listening decision. Spleeter with NeMo placed 411 of 509 chords close (80.7%), two chords short of 81%. SCNet-large with NeMo placed 413 (81.1%). The gap is too small to pick a winner from these ten songs. [#210](https://github.com/tkuenzle/sheetlibrary/issues/210) tracks a repeatable benchmark after #94.

Estimate **$0.030 per song** for the selected steps. They averaged 143 seconds of compute: 27 for Spleeter, 33 for tuning and bass, 20 for NeMo, 42 for beats and 21 for ChordMini. This adds the recorded times, including reused steps, across the ten songs. It is not elapsed time. It excludes MMS, failed runs, local scoring and transfers.

## Licences

Checked on 2026-12-15 to 2026-12-17.

| Model or tool                                                  | What the source says                                                                                                                                                                                                                                                                                                            | Commercial use                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| MMS forced aligner                                             | Weights under CC BY-NC 4.0                                                                                                                                                                                                                                                                                                      | No                              |
| BS-RoFormer (`model_bs_roformer_ep_317_sdr_12.9755`)           | No licence at its source                                                                                                                                                                                                                                                                                                        | No permission given             |
| Demucs (`htdemucs_ft`)                                         | Code MIT. [README](https://github.com/adefossez/demucs#license): "The license of the weights is not clear: MusDB contains some data that were only usable for research purpose."                                                                                                                                                | Unclear                         |
| beat-this (`final0`)                                           | [README](https://github.com/CPJKU/beat_this#license): "The code and the published model weights are released under the MIT license." It adds that some training files are copyrighted or under limited Creative Commons licences.                                                                                               | Yes; training data noted        |
| ChordMini (`btc_model_best.pth`)                               | [MIT](https://github.com/ptnghia-j/ChordMini), the checkpoint included. Trained on FMA, DALI and MAESTRO without labels, and on labelled songs "restricted due to copyright constraints". Its teacher, [BTC](https://github.com/jayg996/BTC-ISMIR19), is MIT, trained on songs "collected from online music service providers". | Yes; training data noted        |
| XLS-R phoneme model (`facebook/wav2vec2-xlsr-53-espeak-cv-ft`) | [Model card](https://huggingface.co/facebook/wav2vec2-xlsr-53-espeak-cv-ft): Apache 2.0. Fine-tuned on Common Voice, which is public domain. XLS-R itself was pretrained on MLS ([CC BY 4.0](https://www.openslr.org/94/)), Common Voice and BABEL.                                                                             | Yes; BABEL's terms not yet read |
| espeak-ng, phonemizer                                          | [GPL 3](https://github.com/espeak-ng/espeak-ng#license-information) or later, the German rules included. It runs on the server and is never shipped, so the GPL asks nothing of us.                                                                                                                                             | Yes                             |

The [Demucs author](https://github.com/facebookresearch/demucs/issues/508#issuecomment-1663033356) says the weights are for research. Open-Unmix's [`umxl`](https://github.com/sigsep/open-unmix-pytorch) is CC BY-NC-SA 4.0.

Two more four-track separators were tested with NeMo:

- [SCNet's author](https://github.com/starrytong/SCNet/issues/35#issuecomment-4999873539) explicitly licenses the SCNet and SCNet-large weights under MIT. The [checkpoint](https://github.com/starrytong/SCNet) was trained on [MUSDB](https://sigsep.github.io/datasets/musdb.html), whose recordings are for academic use. Whether that affects commercial use of the weights remains open.
- [Deezer's paper](https://github.com/deezer/spleeter/blob/master/paper.md) says Spleeter's code and pretrained models are MIT and describes training on internal data. The [README](https://github.com/deezer/spleeter#license) mentions only the code. A [request for clarification](https://github.com/deezer/spleeter/issues/959) remains open.

[Qwen3-ForcedAligner-0.6B](https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B) has Apache 2.0 weights, which allow commercial use. The [training report](https://arxiv.org/html/2601.21337v1#S3.SS3) describes how the Montreal Forced Aligner supplied timing labels, but does not give licences for all the recordings.

The [German wav2vec2 model](https://huggingface.co/jonatasgrosman/wav2vec2-large-xlsr-53-german) also has Apache 2.0 weights. It uses the same XLSR-53 base, fine-tuned on German Common Voice.

[NVIDIA's German Conformer](https://huggingface.co/nvidia/stt_de_conformer_ctc_large) allows commercial use with attribution (CC BY 4.0). Its model card lists German MLS, Common Voice 7 and [VoxPopuli](https://github.com/facebookresearch/voxpopuli#license) (CC0 for the data).

[NeMo](https://github.com/NVIDIA/NeMo/blob/v2.5.0/LICENSE) is Apache 2.0. [Whisper large-v2](https://github.com/openai/whisper#license) and [stable-ts](https://github.com/jianfch/stable-ts/blob/main/LICENSE) are MIT. Whisper's [model card](https://github.com/openai/whisper/blob/main/model-card.md#training-data) describes internet recordings without listing individual licences.

[Montreal Forced Aligner](https://github.com/MontrealCorpusTools/Montreal-Forced-Aligner/blob/v3.3.9/LICENSE) is MIT. The German [acoustic](https://mfa-models.readthedocs.io/en/latest/acoustic/German/German%20MFA%20acoustic%20model%20v3_0_0.html) and [pronunciation](https://mfa-models.readthedocs.io/en/latest/g2p/German/German%20MFA%20G2P%20model%20v3_0_0.html) models are CC BY 4.0. The acoustic model lists Common Voice and [GlobalPhone](https://mfa-models.readthedocs.io/en/latest/corpus/German/GlobalPhone%20German%20v3_1.html), whose entry names ELRA but does not establish commercial rights to the recordings.

The [base XLSR-53 weights](https://huggingface.co/facebook/wav2vec2-large-xlsr-53) are also Apache 2.0. LDC lists [separate agreements for BABEL language packs](https://www.ldc.upenn.edu/data-management/using-data/user-agreements). Its catalogue returned a maintenance page for the [Assamese for-profit agreement](https://catalog.ldc.upenn.edu/license/iarpa-babel-assamese-agreement-for-profit.pdf). On 2026-12-18 the owner dropped this check because neither chosen model uses XLSR-53. BABEL's terms were not verified.

## Separation

The owner chose **no separation** for the aligner tests on 2026-12-16. This avoids relying on the unclear licence of Demucs's weights.

Round 3 split off the vocals with BS-RoFormer, and the bass and the track without vocals and drums with Demucs. Two ways without BS-RoFormer were measured, each with MMS placing the words, only to measure the separation:

- **Demucs alone:** its vocals for the words. In place of BS-RoFormer's instrumental, ChordMini hears Demucs's bass, drums and other added together. That scored 4 chords higher than leaving the third track out, so it stays.
- **No separation:** the words on the full mix. ChordMini hears the mix and its harmonic part (librosa's harmonic/percussive split), and the mix's low notes stand in for the bass track.

| Sheet                         | Sheet chords | Round 3, rerun | Demucs alone | No separation |
| ----------------------------- | ------------ | -------------- | ------------ | ------------- |
| `Rz8kumo1cC9R`                | 87           | 91%            | 89%          | 80%           |
| `BPxmB7N6730z`                | 65           | 77%            | 72%          | 74%           |
| `9b8uaklHI0HX`                | 17           | 82%            | 29%          | 24%           |
| `rReT3wMydSmf`                | 74           | 88%            | 88%          | 85%           |
| `DaYp6kvE9mGv`                | 54           | 63%            | 56%          | 59%           |
| `xD6UeVo6tHdp`                | 11           | 91%            | 91%          | 91%           |
| `bB0NKlzuY6tc`                | 81           | 91%            | 95%          | 91%           |
| `UUQemVkVs0Ca`                | 40           | 78%            | 85%          | 82%           |
| `OjrfbVzess_1`                | 60           | 83%            | 83%          | 83%           |
| `-8NEizVEEBgz`                | 20           | 90%            | 85%          | 85%           |
| **Close**                     | **509**      | **83.5%**      | **80.9%**    | **78.8%**     |
| Loose                         |              | 85.9%          | 83.7%        | 82.7%         |
| Exact syllable                |              | 71.3%          | 67.6%        | 65.8%         |
| Close, without `9b8uaklHI0HX` | 492          | 83.5%          | 82.7%        | 80.7%         |

The per-song numbers are "close". The rerun gives the same totals as the first spike; two songs moved, `Rz8kumo1cC9R` from 93% to 91% and `BPxmB7N6730z` from 72% to 77%. The second sits exactly between two semitones, so its tuning shift can go either way.

Most of the loss is one song. `9b8uaklHI0HX`'s lyrics leave out a repeat the recording sings: with every input, one of its lines seems sung over 98 seconds. Where its words land then depends on small differences in the input, and MMS put only 9% of its words within 0.25 s of round 3 on the Demucs vocals, 2% on the mix. Its 82% in round 3 was partly luck. On the other songs, MMS put 58–100% of the words within 0.25 s of round 3 on the Demucs vocals, and 65–97% on the mix.

Demucs alone also drops the slowest step: BS-RoFormer took 66–205 s per song ($0.41 for the ten), Demucs 38–68 s.

## Aligners on the full mix

**XLS-R fails.** It placed 391 of 509 chords close (76.8%). The target is within about 2 points of round 3's 83%. MMS on the same mix placed 401 close (78.8%). Without `9b8uaklHI0HX`, XLS-R scored 76.4% against MMS's 80.7%. The largest loss was on `rReT3wMydSmf`: 14 fewer close chords.

| Sheet          | XLS-R close | Loose | Exact syllable |
| -------------- | ----------- | ----- | -------------- |
| `Rz8kumo1cC9R` | 82%         | 85%   | 71%            |
| `BPxmB7N6730z` | 69%         | 69%   | 48%            |
| `9b8uaklHI0HX` | 88%         | 88%   | 59%            |
| `rReT3wMydSmf` | 66%         | 72%   | 36%            |
| `DaYp6kvE9mGv` | 65%         | 67%   | 46%            |
| `xD6UeVo6tHdp` | 91%         | 91%   | 82%            |
| `bB0NKlzuY6tc` | 89%         | 94%   | 69%            |
| `UUQemVkVs0Ca` | 82%         | 85%   | 75%            |
| `OjrfbVzess_1` | 80%         | 85%   | 57%            |
| `-8NEizVEEBgz` | 65%         | 85%   | 45%            |
| **XLS-R**      | **76.8%**   | 80.7% | 57.6%          |
| **MMS**        | **78.8%**   | 82.7% | 65.8%          |

German espeak-ng supplied the phonemes. XLS-R ran in 20 s windows with 2 s of context on each side. Its vocabulary lacked `ʏ` (nine occurrences), but all 936 words got start times. All ten answers passed the sheet reader and kept the same lines. Alignment took 2–10 s per song on an L4. The successful runs cost $0.031 in total, about $0.003 per song for alignment alone.

**Qwen3 and German wav2vec2 both fail.** The owner chose whole songs for Qwen3. All were under its five-minute limit. Qwen3 got the mix and the words without any other model's times. It gave 738 of 936 words zero duration. On `xD6UeVo6tHdp` every word started at zero. Some other songs had times beyond the recording. The scores below include these failures. Qwen3 took 53–61 s per song including setup ($0.165 for ten).

German wav2vec2 used the same 20 s windows as XLS-R. It timed all 936 words in the earlier separation run (2–12 s per song for this model). Only its chord placement and scoring needed to run again.

| Sheet          | Qwen3 close | Loose | Exact | German close | Loose | Exact |
| -------------- | ----------- | ----- | ----- | ------------ | ----- | ----- |
| `Rz8kumo1cC9R` | 2%          | 3%    | 2%    | 74%          | 83%   | 61%   |
| `BPxmB7N6730z` | 35%         | 38%   | 18%   | 75%          | 78%   | 54%   |
| `9b8uaklHI0HX` | 29%         | 35%   | 24%   | 76%          | 76%   | 47%   |
| `rReT3wMydSmf` | 26%         | 27%   | 24%   | 78%          | 80%   | 68%   |
| `DaYp6kvE9mGv` | 24%         | 28%   | 19%   | 63%          | 65%   | 46%   |
| `xD6UeVo6tHdp` | 9%          | 9%    | 0%    | 91%          | 91%   | 91%   |
| `bB0NKlzuY6tc` | 16%         | 17%   | 10%   | 88%          | 96%   | 65%   |
| `UUQemVkVs0Ca` | 15%         | 18%   | 12%   | 57%          | 60%   | 50%   |
| `OjrfbVzess_1` | 20%         | 23%   | 13%   | 72%          | 82%   | 40%   |
| `-8NEizVEEBgz` | 10%         | 10%   | 5%    | 75%          | 75%   | 60%   |
| **All**        | **18.9%**   | 21.0% | 13.4% | **74.7%**    | 79.8% | 57.0% |

**No fallback passes on the full mix.** NeMo was closest, with 395 chords close against MMS's 401 on the same mix. Round 3 with separation had 425. That led to the four-track comparison below.

| Sheet          | NeMo close | Loose | Exact | Whisper close | Loose | Exact | Montreal close | Loose | Exact |
| -------------- | ---------- | ----- | ----- | ------------- | ----- | ----- | -------------- | ----- | ----- |
| `Rz8kumo1cC9R` | 83%        | 86%   | 68%   | 78%           | 84%   | 66%   | 63%            | 75%   | 44%   |
| `BPxmB7N6730z` | 72%        | 77%   | 66%   | 74%           | 74%   | 55%   | 58%            | 62%   | 38%   |
| `9b8uaklHI0HX` | 59%        | 59%   | 29%   | 47%           | 47%   | 47%   | 65%            | 76%   | 41%   |
| `rReT3wMydSmf` | 74%        | 80%   | 55%   | 69%           | 69%   | 65%   | 28%            | 32%   | 19%   |
| `DaYp6kvE9mGv` | 65%        | 67%   | 54%   | 44%           | 50%   | 43%   | 44%            | 52%   | 20%   |
| `xD6UeVo6tHdp` | 91%        | 91%   | 91%   | 100%          | 100%  | 100%  | 91%            | 91%   | 91%   |
| `bB0NKlzuY6tc` | 89%        | 96%   | 78%   | 91%           | 98%   | 62%   | 35%            | 42%   | 27%   |
| `UUQemVkVs0Ca` | 88%        | 88%   | 80%   | 95%           | 95%   | 80%   | 62%            | 72%   | 55%   |
| `OjrfbVzess_1` | 77%        | 80%   | 52%   | 83%           | 88%   | 65%   | 77%            | 78%   | 53%   |
| `-8NEizVEEBgz` | 65%        | 80%   | 55%   | 75%           | 75%   | 65%   | 40%            | 55%   | 25%   |
| **All**        | **77.6%**  | 81.9% | 63.7% | **76.0%**     | 79.2% | 62.3% | **52.3%**      | 59.1% | 36.5% |

NeMo aligned German Conformer predictions from 20 s windows. Whisper used stable-ts with the supplied words. On `rReT3wMydSmf`, retrying without punctuation splits recovered two missing words. Montreal generated German pronunciations for the supplied spellings and retried with a wider search when needed. All three returned times for all 936 words.

Mean alignment time and estimated compute cost per song, from the saved runs. These exclude setup outside the timed step, failed jobs and chord processing. Montreal ran on CPU, the others on an L4.

| Aligner         | Seconds | Cost per song |
| --------------- | ------- | ------------- |
| XLS-R           | 9.0     | $0.0026       |
| Qwen3           | 55.4    | $0.0163       |
| German wav2vec2 | 6.0     | $0.0018       |
| NeMo            | 29.0    | $0.0085       |
| Whisper         | 50.3    | $0.0148       |
| Montreal        | 68.5    | $0.0060       |

## NeMo with four-track separation

The owner asked to try SCNet-large and Spleeter after all six aligners missed the target on the full mix. Each aligner heard only the vocals. ChordMini heard the tuned mix, bass plus other, and bass plus drums plus other. The bass track supplied the low notes. We reused the same beats and mix predictions for both and checked that all ten key shifts matched the full-mix run.

| Input and aligner  | Close     | Loose | Exact syllable | Close without `9b8uaklHI0HX` |
| ------------------ | --------- | ----- | -------------- | ---------------------------- |
| Round 3, MMS       | 83.5%     | 85.9% | 71.3%          | 83.5%                        |
| Full mix, NeMo     | 77.6%     | 81.9% | 63.7%          | 78.3%                        |
| SCNet-large, MMS   | 82.7%     | 86.2% | 69.9%          | 83.5%                        |
| SCNet-large, NeMo  | 81.1%     | 83.7% | 71.3%          | 82.5%                        |
| Spleeter, MMS      | 78.6%     | 81.3% | 64.4%          | 80.3%                        |
| **Spleeter, NeMo** | **80.7%** | 83.7% | 68.6%          | 81.5%                        |

SCNet-large with NeMo placed 18 more chords close than the full mix. It placed 14 more chords on the exact syllable than Spleeter.

The first count mistook a standalone `x2` on an instrumental line for a lyric. That shifted all later lines in four answers. The tables use the corrected counts for SCNet-large with NeMo, Spleeter with MMS, Whisper and Montreal. The scorer now checks each answer against the aligned lyrics.

| Sheet          | SCNet close | Loose | Exact | Spleeter close | Loose | Exact |
| -------------- | ----------- | ----- | ----- | -------------- | ----- | ----- |
| `Rz8kumo1cC9R` | 86%         | 90%   | 75%   | 84%            | 89%   | 72%   |
| `BPxmB7N6730z` | 63%         | 66%   | 57%   | 68%            | 69%   | 55%   |
| `9b8uaklHI0HX` | 41%         | 53%   | 29%   | 59%            | 65%   | 35%   |
| `rReT3wMydSmf` | 82%         | 84%   | 76%   | 86%            | 91%   | 74%   |
| `DaYp6kvE9mGv` | 63%         | 65%   | 57%   | 59%            | 61%   | 52%   |
| `xD6UeVo6tHdp` | 91%         | 91%   | 91%   | 91%            | 91%   | 91%   |
| `bB0NKlzuY6tc` | 95%         | 99%   | 84%   | 93%            | 98%   | 83%   |
| `UUQemVkVs0Ca` | 90%         | 90%   | 85%   | 88%            | 88%   | 82%   |
| `OjrfbVzess_1` | 90%         | 92%   | 73%   | 83%            | 85%   | 65%   |
| `-8NEizVEEBgz` | 90%         | 90%   | 65%   | 90%            | 90%   | 60%   |

Both runs timed all 936 words. All ten sheets from each combination passed the reader and kept the same lines. Separation alone averaged 25.8 s on an L4 ($0.0076 per song) for [SCNet-large](https://github.com/ZFTurbo/Music-Source-Separation-Training/releases/tag/v1.0.9) with 11 s windows and 75% overlap, and 26.6 s on CPU ($0.0023 per song) for [Spleeter 4stems](https://github.com/deezer/spleeter/releases/tag/v1.4.0). The timed steps for both comparisons, including MMS, cost about $0.42 in total, excluding reused work and failed starts.
