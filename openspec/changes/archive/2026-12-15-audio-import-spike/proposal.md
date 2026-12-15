# Proposal

## Why

Audio import (#94) needs models that put chords on the right syllable of Swiss German lyrics. Nobody knows which models do that, or whether any do. This spike finds out before anything is built (#202).

## What Changes

- Input per song: an mp3 and its lyrics. The lyrics are required, so the words stay right and the models only place chords on them.
- Songs: the photo test set's songs (#191) that the owner has a recording of. All are Swiss German. The lyrics, sections and line breaks come from each song's sheet.
- Alignment first: when each word is sung. No aligner is trained on Swiss German, so MMS and a German wav2vec2 model are tried and checked on their own, before any chords.
- Then the full pipeline on a rented GPU: a vocal splitter, a beat tracker, a chord model, and chords placed on syllables by time. Run once with plain code and once with Claude cleaning up the result.
- No bar up front. The owner inspects each result by hand, shown as chords above the lyrics, against the song's sheet transposed to the recording's key.
- A write-up in `docs/audio-import-spike.md`: which models work, what each costs and how long it takes, and what #94 should build on.
- No audio, lyrics or results in the repository.

Not in this spike: the app side of #94 (upload, jobs, storage, the GPU service in Terraform), lyrics transcription (#203), YouTube links (#204).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The app's behavior doesn't change, so the change skips specs.

## Impact

- `docs/`: a new `audio-import-spike.md`.
- No code in the app. The spike's scripts go in `spikes/audio-import/`, as the starting point for #94, without songs, lyrics or results.
- A GPU account the owner sets up, and a few dollars of GPU time.

## Open Questions

- Which GPU host. Modal is the default.
- Whether the benchmark's `score.ts` numbers are reported per song, as information only.
- How intros and instrumental parts come out: their own sections, or lines of chords only next to the sections around them.
- What to do with a recording that doesn't match its sheet, beyond the key.
- Whether a hosted music API, such as Music.ai, is tried as well.
