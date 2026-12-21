# Design

## Context

The spike looked for a chord sounding within eight letters of a printed change. That can credit one chord several times. The app's `readRecording` also drops guesses above the highlight threshold, and `pipeline.process` deletes word times with its scratch files.

## Goals / Non-Goals

Review each recording once and reuse the result across model and threshold comparisons. Keep review outside the library. This change measures the effect of omitted repeats; #205 handles them.

## Decisions

### Review a private copy locally

Use a local review page with the existing chord editor and a recording player. Keep references and runs under a separate `audio/` tree in `sheetlibrary-dataset`, keyed by sheet ID. Link to the MP3 and copy the photo sheet once. Save the reviewed sheet, tuning or test assignment, unsure ranges and omitted line occurrences together. Copying by occurrence keeps identical choruses distinct.

Let the reviewer fix the key and repeats before generating playback cues. Use the first and last aligned words of each line for replay and keep manual seeking available. Recompute cues when the lyrics change. These times help listening only; scoring against them would let a bad alignment grade itself.

For a second review, compare the complete import with the reference saved in that run. Group disagreements by sung occurrence or instrumental gap. Keep this list fixed while the reviewer edits a separate copy, so corrections cannot move the next listening target. Reuse the run's playback cues.

### Run the same models with private diagnostics

Use a benchmark-only Modal command with the service image, input checks and pipeline from the checkout. Capture line cues before scratch cleanup, the raw answer with all guesses, and time inside the L4 job. This avoids exposing diagnostics through the signed-in app. Read the answer locally with `readRecording` and the app's configured threshold. Keep raw guesses in emitted order for rescoring.

Measure elapsed time at the caller. Estimate cost from the recorded resource rates and job duration, including CPU work while the GPU is reserved. Keep that estimate distinct from the bill. Record the revision, reference version, input variant and threshold with each run.

### Match changes once per scoring rule

Use the sheet parser's canonical suffix and compare pitches by sound. For the simplified score, keep the underlying triad (for example, Bm7b5 becomes Bdim). Align ordered changes by minimum edits: substitute, insert or delete for one each. Break ties by preferring matching locations, then shorter moves. Report edits per 100 reference changes with the counts, so extra chords always cost something.

Use the supplied line order to identify sung locations and the gap between lines to identify each instrumental passage. Match instrumental chords in order within their gap. Remove unsure ranges on both sides before matching. For the repeat comparison, restrict both runs and the reference to the same retained sung occurrences.

Keep the first occurrence of a held chord when scoring each sheet. Start again at a section boundary, a switch between singing and playing, or a gap in the judged lines. Keep original indices so each change still points to its own guesses. The comparison uses the same rule to choose passages and shows both sheets as written.

Compare the reviewed letter position with the imported one for exact placement. Count neighboring syllables with the service's Swiss German syllable rules, independent of predicted word times. For combined F1, match equal symbols at the same sung position one to one. Pool counts before computing overall rates. Show an unavailable rate when its denominator is zero.

### Compare highlights without rerunning the models

Keep the app result separate from the budget comparison. For each budget, raise one threshold across the run as far as the budget allows, keeping tied scores together. Report the actual share reached. Use all emitted chords for effort, and only judged ones for error rates. An alternative can fix a name; it cannot remove an extra chord or move a change.

## Risks / Trade-offs

- Swiss German syllable boundaries can differ from dictionary splits. Keep the reviewer's chosen letter as the exact target and inspect disagreements in the pilot.
- Changed references can look like model improvements. Compare matching song, reference and variant versions within each set, and report failures separately.
- The command measures the checked-out pipeline and answer reader. Its elapsed time excludes the browser and Worker.
