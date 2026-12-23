# Proposal

## Why

Two of the ten benchmark imports came out a semitone above their reviewed keys (#217). Both scored 0% on sung chord changes with complete lyrics, even though many changes landed on the right syllables.

## What Changes

- Round the recording to the nearest standard pitch. Choose the higher pitch exactly halfway between two notes.
- Use the same correction for the sheet key, chord roots and both alternatives.
- Check known sharp and flat shifts. Compare the two affected recordings and the other eight separately, keeping the reviewed keys and version 3 scoring fixed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `audio-import`: Define how the importer chooses a key and names chords when a recording falls between semitones.

## Impact

This affects tuning and chord selection in `services/audio-import`. The editor, service response format and benchmark rules stay unchanged.
