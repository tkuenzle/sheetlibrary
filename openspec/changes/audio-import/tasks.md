# Tasks

## 1. Recording and lyrics

- [x] 1.1 Set up `services/audio-import` with pinned Python environments and model weights. Verify each selected model loads in the Modal image. Document versions, licences and the German Conformer attribution.
- [x] 1.2 Read MP3 tags and check the file, size, duration and required lyrics before GPU work. Test both limits, a renamed non-MP3, missing lyrics and tagged and untagged MP3s.
- [x] 1.3 Split lyrics into sections and lines for alignment. Test blank lines, standalone `[Chorus]`, parentheses and a written-out repeat against the expected words and labels.

## 2. From sound to a sheet

- [x] 2.1 Port Spleeter, tuning, bass and NeMo timing from `spikes/audio-import/pipeline.py`. Check a private sample against the selected run in `docs/audio-import-models.md` for track lengths and word times.
- [x] 2.2 Run beat-this and ChordMini on the inputs in `design.md`. Port the key and chord scoring from `decode.py`. Compare beats, key and chord changes with the spike on the same sample.
- [x] 2.3 Adapt `place.py` to emit the photo answer with explicit sections. Test a mid-word change, a short gap and an instrumental intro played twice in a separate section without `x2`.
- [x] 2.4 Emit scores in chord order from full beat averages. Test a lower-ranked chosen chord, a candidate missing from one beat's top three and both occurrences of an instrumental repeat.
- [x] 2.5 Add the GPU-free Python tests to `just check` and CI. Verify they pass locally without model downloads or Modal credentials.

## 3. The job and the Worker

- [x] 3.1 Add protected Modal start, status and cancel calls around one bounded job. Test with stand-ins that each step is reported, a finished result can be fetched after a pause and Cancel stops work.
- [x] 3.2 Use temporary audio files and keep only the step in the progress store. Check logs and persistent storage after success, failure and cancellation for song data.
- [x] 3.3 Add the Worker routes and signed job tokens. Test missing sessions, foreign origins, oversized uploads, tampered tokens and another user's status and cancel requests without calling Modal.
- [x] 3.4 Read the answer with `readPhotoAnswer`, attach the key, tags and guesses, and check the sheet. Use a shared Python and TypeScript fixture to test literal punctuation, chord order, flat keys and mismatched guesses.
- [x] 3.5 Set the Worker threshold by hand from private spike results. Record the observed share of errors caught and chords highlighted against the aims in `design.md`. Test values below and at the threshold.
- [x] 3.6 Wire up real and fake services in the Worker config. Verify local and end-to-end runs can start, poll and cancel a fake job with no external requests.

## 4. The library

- [x] 4.1 Add the recording choice to `newSheetItems`, `NewSheetProvider` and the first-sheet cards. Update menu, card and motion tests for all four choices, including the phone's nearest-first order.
- [x] 4.2 Build the dialog with an MP3 picker, lyrics, repeat hint and limits. Test required inputs and retry with both inputs kept. Match the new words in `docs/ui-text.md`.
- [x] 4.3 Show upload percentage, then each server step with elapsed time. Test a paused browser returning to the same job and a missed poll without a second upload.
- [x] 4.4 Stop the upload or cancel the job on every dialog close. Test closing during upload, while the job token is arriving and just before the result. Verify no sheet is created.
- [x] 4.5 Save once through `importSheet` and open the editor. Test tagged and untitled imports end to end, including the set key, sections, trying an alternative and reopening the saved sheet.

## 5. Deployment

- [x] 5.1 Document the two Modal apps, spending limit, credentials and seven-day retention. Verify the preview credentials cannot deploy to production.
- [x] 5.2 Deploy the service before the Worker in `ci.yml` and `deploy.yml`. Check that preview sites use the shared preview service, production uses its own and fork checks need no secrets.

## 6. Integration checks

- [x] 6.1 Run `just check` and `just spec-check`. Verify both pass.
- [x] 6.2 Use `browser-check` at phone and desktop widths. Verify both entry points, progress, retry, cancellation and the sheet in the editor.
- [ ] 6.3 Import a private test song on the real preview. Compare its words, key, chord positions and highlights with the spike. Cancel a second run and confirm the job stops and the library gains no sheet.
