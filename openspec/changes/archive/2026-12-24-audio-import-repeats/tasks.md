# Tasks

## 1. Score expanded lyrics

- [x] 1.1 Match added lines to the complete review in order. Test a partial chorus, a false repeat and a changed word.
- [x] 1.2 Score words and chord placement on recovered lines. Test two passes with different chords and check that the next verse keeps its score.
- [x] 1.3 Document the counts in `docs/audio-benchmark.md`. Check the saved baseline gives 88 missing exact lines and six missing varied lines.

## 2. Compare ways to hear a repeat

- [x] 2.1 Share vocal tracks and NeMo scores within the private benchmark job. Test that the shorter input runs without access to the review or complete lyrics.
- [x] 2.2 Try guided recognition. Test that a repeated line can change a word while the supplied line stays intact.
- [x] 2.3 Match the vocals against themselves. Check that a matching passage can bring back a chorus after another verse.
- [x] 2.4 Transcribe the vocals freely, then reconcile the transcript with the input. Check that both inputs start from the same raw transcript.
- [x] 2.5 Align each expanded text and place chords. Verify the documented benchmark command runs all three methods and the current importer on one recording.

## 3. Judge the results

- [x] 3.1 Run the ten complete and seven shortened inputs. Compare recovered lines, false additions, word errors, chord placement, time and cost for each method.
- [x] 3.2 Check the six varied lines and ambiguous repeat positions by ear. Record disagreements in the private dataset.
- [x] 3.3 Write up the measurements and recommendations for #205 and #203 in `docs/audio-import-repeats.md`. Check the public changes contain no recordings, lyrics or private results.

## 4. Try matching passages

- [x] 4.1 Group consecutive vocal matches and compare fixed speed with flexible timing. Test a partial repeat, a tempo change and a complete input.
- [x] 4.2 Compare both trials with single lines on the same 17 inputs. Count whole and partial passages and check the results on complete inputs.
- [x] 4.3 Report line, word and chord scores, time and cost. Check how identical passes and the uncertain passage affect the conclusion.

## 5. Detect changed words in known repeats

- [x] 5.1 Pair the seven changed lines and 87 unchanged lines with supplied examples. Test that scoring receives only audio and times.
- [x] 5.2 Compare NeMo and XLSR-53 with duration and vocal similarity. Measure false alarms with each song held out in turn.
- [x] 5.3 Check whether scoring short stretches catches changes missed on whole lines.
- [x] 5.4 Report the results and limits separately from passage recovery. Keep the pairs and scores private.

## 6. Try a multimodal model

- [x] 6.1 Compare independent transcription and a two-clip prompt on the 94 pairs. Test that the prompt cannot see the reviewed answer.
- [x] 6.2 Run the same requests on the original mix and separated vocals. Check changed words and unwanted edits against copying.
- [x] 6.3 Ask for whole songs in singing order using only the shorter lyrics and estimated times. Check repeat coverage and alignment.
- [x] 6.4 Check agreement on first and last words against unchanged pairs. Count the words fixed and the errors introduced.
- [x] 6.5 Document the results, cost and limits. Keep transcripts in the private dataset.

## 7. Ship passage matching

- [x] 7.1 Add missing repeats in the import's lyrics step when there are at least two sections. Test an added chorus, complete lyrics and lyrics without breaks.
- [x] 7.2 Report added lines from the benchmark job. Leave them out of the chord scores and count them in the report. Check a saved run keeps its scores.
- [x] 7.3 Update the hint in the dialog, its test and `docs/ui-text.md`.
- [x] 7.4 Run the ten songs through the shipped job. Check it gives the same lines as the experiment.
- [x] 7.5 Try fresh songs on the preview. Two imports got extra lines. #230 covers that.
