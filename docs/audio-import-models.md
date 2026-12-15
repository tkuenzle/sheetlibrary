# Audio import models (M9)

Which models can audio import (#94) use if it becomes commercial? The audio import spike (`docs/audio-import-spike.md`) built its round 3 pipeline from models that may not allow that. This spike (#209) looks for replacements that keep its results. The plan is in `openspec/changes/audio-import-models`. As in the first spike, songs are named only by sheet id.

## Licences

Read at the source on 2026-12-15. This is a reading of what each source says, not legal advice.

| Model or tool                                                  | What the source says                                                                                                                                                                                                                                                                                                            | Commercial use                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| MMS forced aligner                                             | Weights under CC BY-NC 4.0                                                                                                                                                                                                                                                                                                      | No                              |
| BS-RoFormer (`model_bs_roformer_ep_317_sdr_12.9755`)           | No licence at its source                                                                                                                                                                                                                                                                                                        | No permission given             |
| Demucs (`htdemucs_ft`)                                         | Code MIT. [README](https://github.com/adefossez/demucs#license): "The license of the weights is not clear: MusDB contains some data that were only usable for research purpose."                                                                                                                                                | Unclear                         |
| beat-this (`final0`)                                           | [README](https://github.com/CPJKU/beat_this#license): "The code and the published model weights are released under the MIT license." It adds that some training files are copyrighted or under limited Creative Commons licences.                                                                                               | Yes; training data noted        |
| ChordMini (`btc_model_best.pth`)                               | [MIT](https://github.com/ptnghia-j/ChordMini), the checkpoint included. Trained on FMA, DALI and MAESTRO without labels, and on labelled songs "restricted due to copyright constraints". Its teacher, [BTC](https://github.com/jayg996/BTC-ISMIR19), is MIT, trained on songs "collected from online music service providers". | Yes; training data noted        |
| XLS-R phoneme model (`facebook/wav2vec2-xlsr-53-espeak-cv-ft`) | [Model card](https://huggingface.co/facebook/wav2vec2-xlsr-53-espeak-cv-ft): Apache 2.0. Fine-tuned on Common Voice, which is public domain. XLS-R itself was pretrained on MLS ([CC BY 4.0](https://www.openslr.org/94/)), Common Voice and BABEL.                                                                             | Yes; BABEL's terms not yet read |
| espeak-ng, phonemizer                                          | [GPL 3](https://github.com/espeak-ng/espeak-ng#license-information) or later, the German rules included. It runs on the server and is never shipped, so the GPL asks nothing of us.                                                                                                                                             | Yes                             |

Other open separators have the same problem as Demucs. [Spleeter](https://github.com/deezer/spleeter#license) licenses only its code. Open-Unmix's best model, [`umxl`](https://github.com/sigsep/open-unmix-pytorch), is CC BY-NC-SA 4.0, and its others are trained on MusDB. The checkpoints that audio-separator offers are community-trained, mostly without a licence.

BABEL is sold by LDC, whose catalogue was down for maintenance when checked.

## Separation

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
