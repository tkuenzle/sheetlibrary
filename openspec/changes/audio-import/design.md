# Design

## Context

Photo import waits on one request. Audio takes minutes. The scripts in `spikes/audio-import` run separate commands against a shared volume of recordings, then finish locally. See `docs/audio-import-models.md` for the chosen models and their licences.

## Goals / Non-Goals

Keep the work alive while the phone sleeps. Reuse the sheet reader, save path and editor. Avoid a job history, a jobs table, R2 and a new sheet format.

## Decisions

### The dialog owns a handle, the server owns the work

The browser sends one multipart `POST /api/audio-import`. The Worker checks the session and origin as for photos, bounds the upload and forwards it to a protected Modal web function. Check the MP3, duration and lyrics before starting the GPU. Read title and artist from the tags. Use `spawn()` to return promptly rather than holding an HTTP connection open.

The Worker signs the call ID with the signed-in user's ID and an environment-specific secret. Keep the token in the open dialog. Status and cancel requests carry it in the body. Verify it against the current session before contacting Modal. Only the Worker holds the Modal proxy credentials.

Modal's `get(timeout=0)` gives the result or says it is pending. A Modal Dict keyed by call ID holds just the current step. Poll one request at a time and check again on return to the page. Compute elapsed time from the upload finish time, not the number of ticks. A missed poll is no reason to start a second job.

On close, invalidate the attempt before the exit animation, abort the upload or stop polling, and cancel the call. If the start reply is already on its way, cancel the returned handle too. Ignore late results. Only a live dialog can pass a result once to `importSheet` and `importedSheetPath` in `NewSheetProvider`.

### One cancellable job per song

Run the selected steps in `services/audio-import` in one Modal job. Keep the spike's conflicting Python dependencies in separate environments within the image. Use per-job scratch space for tracks and cache only model weights across jobs. This costs some GPU time during CPU work but avoids leaving child calls running after Cancel.

- Split with Spleeter 4stems. Correct tuning and keep the bass evidence. Match the words on the vocals with NVIDIA's German Conformer and NeMo Forced Aligner. Use beat-this for beats and bars.
- Run ChordMini on the tuned mix, bass plus other, and bass plus drums plus other. Keep the spike's key, bass and chord-change scoring. Place changes using the timed letters and Swiss German syllable breaks, without a language model cleanup.
- Read headings and blank lines before alignment. Write explicit section boundaries because the photo reader ignores blank lines. For instrumental bars keep the longest sounding chord and each occurrence of a repeated passage. Replace the spike's `x2` shortcut and put these lines in their own sections.

### Send the scores beside the answer

Return the photo answer text, tags, detected key and a list of guesses in emitted chord order. This keeps probabilities out of the photo prompt and chord syntax. Protect literal brackets and braces in lyric text when writing and reading the answer. Use `readPhotoAnswer`, check the chord count and chosen symbols in order before attaching guesses, then check the finished sheet. Reject mismatches rather than shift guesses onto later chords.

Average the full, unrounded beat probabilities in `decode.py` over each emitted chord's span before taking the two strongest other chords. Keep the chosen chord even when it ranks lower. Exclude "no chord" from the choices. Spell all three in the detected key. The spike's rounded top three per beat lose information needed for this calculation.

The Worker compares the chosen average with a config value before rounding for display. Set the first value by hand from the spike results, aiming to flag about three in four errors while highlighting at most a quarter of the chords. These are tuning goals, not a benchmark gate.

## Risks / Trade-offs

- **A tab disappears without cancelling.** The job can finish unused. Bound its run time and use Modal's spending limit rather than a daily user cap.
- **Temporary retention.** [Modal Functions](https://modal.com/docs/guide/security#data-retention) can retain inputs and outputs for seven days, even after Cancel. Keep song data out of logs and persistent volumes.
- **Another pull request replaces the shared service.** Keep the response compatible with deployed preview Workers. Use separate preview and production credentials.

## Deployment

Use two restricted Modal environments in the same workspace. They share the monthly credits and spending limit. Give each deployment and Worker access to its own environment only.

Deploy the Python service from the existing preview and production jobs before the matching Worker. Select the service URL, signing secret and proxy credentials per environment. Keep deployment credentials in CI. Select a fake service for local and end-to-end runs. To roll back, restore the previous Worker first, then revert the service. Existing sheets already support set keys and alternatives.
