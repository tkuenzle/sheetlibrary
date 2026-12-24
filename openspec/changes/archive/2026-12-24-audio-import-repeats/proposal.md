# Proposal

## Why

When the lyrics leave out a repeat, audio import can put its chords on the wrong words or treat singing as an instrumental break. Of 94 lines left out of the seven shorter benchmark inputs, 88 repeat exactly and six change a few words. Can we recover both kinds from the recording (#205)?

## What Changes

- Compare the current import with three ways to find repeats: recognition guided by the lyrics, matching the vocals against themselves, and free transcription.
- Follow up the vocal comparison by matching several lines together. Allow the second pass to speed up or slow down.
- Check whether the sound of two known passes can tell us that the words changed. Count changes found and false alarms before guessing replacements.
- Compare a multimodal model with speech recognizers on the original mix and isolated vocals. Try supplying the earlier wording and asking the model to write out the song in singing order.
- Write out the repeats each method finds in singing order. Keep the supplied lines intact and try to transcribe variations in the added lines.
- Measure missed and extra lines, changed words and chord placement. Check for unwanted additions on complete lyrics.
- Ship the passage matching that works best. Real imports add the missing repeats and copy the supplied words. Lyrics without section breaks stay as they are, because matching added unwanted lines there.
- Ask for a blank line between sections in the import dialog.
- Recommend what to use for #205 and say what free transcription tells us about importing without lyrics (#203).

### Out of scope

Making lyrics optional and marking uncertain words in the editor. Word marking can follow separately. Correcting repeats sung with different words moves to #228. Stopping the extra lines seen on new songs moves to #230.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `audio-import`: Add repeats the lyrics leave out.
- `audio-benchmark`: Score added lines and their chords alongside the existing comparison of retained lines.

## Impact

The import job on Modal gets the matching in its lyrics step, and the dialog gets a new hint. The experiment uses the audio benchmark, the models in `services/audio-import` and the private recordings. It needs GPU time on Modal. Only measurements and findings by sheet ID go in the public write-up.

## Open Questions

- Should the editor point out which lines were added, so the user can check them?
