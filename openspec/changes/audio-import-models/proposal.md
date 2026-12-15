# Proposal

## Why

Audio import (#94) will probably become commercial: credits may pay for the GPU time. Two models in the spike's round 3 pipeline (#202) may not allow that. MMS, which finds when each word is sung, has weights under CC BY-NC 4.0. BS-RoFormer, which splits off the vocals, has no licence at its source. This spike finds replacements that allow commercial use and keep the results, before #94 builds on them (#209).

## What Changes

- Vocals: Demucs's vocal track replaces BS-RoFormer's. Demucs is MIT and already runs for the bass, so the slowest step goes away.
- Words: candidates replace MMS, tried in this order on the Demucs vocals, in 20 s windows as in the spike:
  1. The XLS-R phoneme model (`facebook/wav2vec2-xlsr-53-espeak-cv-ft`, Apache 2.0), with the lyrics turned into phonemes by espeak-ng (German).
  2. `Qwen/Qwen3-ForcedAligner-0.6B` (Apache 2.0).
  3. The German wav2vec2 model from the spike (`jonatasgrosman/wav2vec2-large-xlsr-53-german`, Apache 2.0).
  4. Only if all three fail: NVIDIA's German Conformer-CTC with the NeMo Forced Aligner, Whisper-based timing, or the Montreal Forced Aligner. Swiss German models stay out.
- A candidate passes if "close" stays within about 2 points of round 3's 83%, and by ear it is no worse than MMS. The first one to pass wins, and later ones are not tried.
- MMS runs once on the Demucs vocals, as a check of the vocals only. It is never in the product.
- Each licence is confirmed at its source: beat-this, every aligner tried and the data it was trained on, espeak-ng, and BS-RoFormer if it comes back.
- The findings are written up for #94. No audio, lyrics or results go in the repository.

Not in this spike: anything in the app, or the service for #94.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The app's behavior doesn't change, so the change skips specs.

## Impact

- `spikes/audio-import/`: the scripts get the new models, and the aligner becomes a setting of every step that reads word times.
- `docs/`: the write-up.
- A few dollars of GPU time on Modal, and the owner's time to listen.

## Open Questions

- The third track ChordMini listens to was BS-RoFormer's instrumental. Proposed: replace it with Demucs's bass, drums and other added together, or drop it, whichever scores higher, without listening.
- Qwen3-ForcedAligner takes a clip and the words sung in it, so 20 s windows don't fit it as they are. It only runs if the XLS-R model fails; then whole songs, or windows cut from another aligner's times.
- What replaces beat-this if its weights turn out not to allow commercial use.
- Where the write-up goes: a new section in `docs/audio-import-spike.md`, or its own page.
- Whether #94's notes are updated with the chosen models once this is done.
