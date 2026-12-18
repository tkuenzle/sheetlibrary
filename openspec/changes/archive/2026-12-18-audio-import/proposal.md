# Proposal

## Why

Sometimes a recording and the words are all a musician has. The model comparison (#209) placed about four in five chords close to the right spot, and the editor now lets people try other likely chords (#207). Closes #94.

## What Changes

- Add "From a recording…" to "New sheet" and a fourth card to the empty library. Ask for one MP3 and its lyrics.
- Show upload progress, then the current step and elapsed time. Closing the dialog cancels the import. A locked phone can catch up when it wakes.
- Keep the words, lines and supplied section labels. Place chords on syllables and give instrumental passages their own unlabeled sections, with repeats written out.
- Open the sheet in the editor with the recording's key set, its title and artist from the MP3 tags, and other likely chords on uncertain changes.

Links (#204), finding the words (#203), filling in missing repeats (#205) and the benchmark (#210) are separate work.

## Capabilities

### New Capabilities

- `audio-import`: read a recording and lyrics into a sheet, report progress and stop a job.

### Modified Capabilities

- `library-page`: the fourth way to start a sheet, its dialog and the handoff to the editor.
- `site-layout`: all four choices in the rail and on phones.
- `site-hosting`: deploy audio import to production and one shared preview.

## Impact

`apps/web` sends recordings through the Worker to a new Python service in `services/audio-import` on Modal. GitHub Actions deploys it. Local development and automated tests use a fake. Sheet Library keeps no recording; Modal may keep function inputs and outputs for up to seven days.
