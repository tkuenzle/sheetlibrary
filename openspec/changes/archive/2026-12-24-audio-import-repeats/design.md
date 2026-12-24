# Design

## Context

NeMo already scores possible sounds and word fragments throughout the vocal track. `align.py` then fits the supplied words in order. The saved run `2026-12-23T11-04-06.243Z` has letter times and beat choices, but lacks those recognition scores. A line over 15 seconds flagged all seven shortened inputs and three complete ones. It can also be far from the omission.

## Goals / Non-Goals

Compare the methods on the same vocals and with the same chord settings. Ship only flexible passage matching. Keep the other methods in the private benchmark. Leave the editor alone.

## Decisions

**Separate finding words from timing them.** Use the ten recordings to produce the vocal tracks and NeMo scores again. Reuse them across methods and input variants. Each attempt sees only the recording and its own input. Keep the full review and omission list for scoring.

- **Guided recognition:** Follow the supplied lines in order, allowing another pass through a line or group of lines. Favor the supplied spellings but allow words to change in the extra passes. Compare each proposed repeat with continuing without it.
- **Vocal matching:** Look for similar stretches of singing across the recording. Use the matched lines as the proposed repeat. Copying them gives a baseline for the value of transcribing changes.
- **Free transcription:** Decode the vocals without seeing any lyrics. Compare that transcript with the input to find extra passages and their wording. Keep the raw transcript for a separate look at #203.

Time each expanded text with the existing aligner before choosing and placing chords. This lets the second pass have its own chords. Run the current importer unchanged for comparison.

**Find passages before changing words.** The first vocal search recovered 38 lines and added six on complete inputs. First group its fixed-speed matches. Then allow local changes in speed with dynamic time warping. Require neighboring lines to agree on order and timing. Keep several possible locations and compare each insertion with leaving that stretch alone. Copy the supplied words in both trials so we can measure placement separately from transcription.

**Match occurrences before scoring words.** The scorer currently rejects an added sung line. For the experiment, track which lines came from the input. Match additions to omitted lines in order between those anchors, allowing wording to differ. Count missing and extra lines separately. Compare words and syllable positions within each matched pair. Keep the existing scores on supplied lines so a gain on repeats cannot hide a worse next verse.

**Isolate changed wording.** Give the detector a pair of line times from the complete import. Compare the two performances using NeMo and XLSR-53 sound scores. Use duration and vocal similarity as controls. Keep the actual words and the listening verdicts out of the detector. Set thresholds from unchanged examples in other songs. This tests a pair once found. It says nothing about how often the importer can locate that pair.

**Check short stretches too.** A single changed word can have little effect on the average for a whole line. Follow the alignment between the two performances and score the strongest local difference. Use the same controls and report this follow-up separately.

**Test whether the lyrics help or bias transcription.** Use identical cuts on the mix and the separated vocals. Let Whisper, Qwen3-ASR and Voxtral hear each pass separately. Also give Voxtral both clips with the supplied wording. Score the changed lines separately so copying every example cannot hide a failure. For whole songs give Voxtral the shorter input and approximate cues from the passage matcher. Keep the complete review out of that request.

**Check agreement at the edges.** In the pilot all three models heard the changed first word in isolation. Test a narrow rule offline. Change the first or last word of a copy only when two models hear the supplied word in the first clip and agree on its replacement in the second. Report this separately because the pilot suggested the rule.

**Ship flexible matching in the lyrics step.** It restored 82 of 94 lines on the tuning songs and added none to complete lyrics. The step already has the model, the scores and the vocals loaded, so it can match and time the longer text without a new step. Do nothing when the lyrics have a single section. Without section breaks the matcher added three unwanted lines to complete lyrics.

**Keep the benchmark comparable.** The job reports which lines it added. The existing chord scores leave those lines out, so they still compare the same supplied lines. The report counts restored, missing and extra lines beside them.

## Risks / Trade-offs

- The matcher was tuned on the ten songs it was measured on. Two test imports with new songs got extra lines. We ship it anyway and fix that in #230.
- A copied line has the wrong words where the singer changes them. #228 covers that.

- Identical choruses can make two insertion points sound the same. Check ambiguous matches against the recording and report how they affect the counts.
- Listening found a seventh changed line, with a new word. All seven changes come from two tuning songs. Report each song separately and check whether duration alone explains the result.
