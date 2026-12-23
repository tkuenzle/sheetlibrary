# Tasks

## 1. Measure the recording in semitones

- [x] 1.1 Use 12 bins per octave for estimation and shifting in `music.py`. Test that either sign of an exact 50-cent offset selects the higher pitch.
- [x] 1.2 Check generated C major audio with the service's librosa version. Verify 0, ±5 and ±45 cents keep C, +55 gives Db and −55 gives B.
- [x] 1.3 Remeasure the ten recordings. Check the units fix alone on `UUQemVkVs0Ca` and `Rz8kumo1cC9R`, recording each key before and after alignment to the original mix.

## 2. Keep the tracks in tune with each other

- [x] 2.1 Average the three corrected tracks directly in `decode.py`. Test that a conflicting original mix cannot move the key, chosen chord or either alternative by a semitone.
- [x] 2.2 Adjust the bass analysis in `music.py` by the same measured offset. Check sharp and flat bass notes against the corrected chord roots.
- [x] 2.3 Compare the two affected imports with alignment removed, then with bass corrected too. Record which step changes each key and remove the unused original mix prediction. Run `just audio-test`.

## 3. Check the ten reviewed recordings

- [x] 3.1 Run fresh imports with complete lyrics against the unchanged version 3 baseline. Check each key, including all eight previous matches, and explain any disagreement using the measured offsets.
- [x] 3.2 Report before and after simplified and exact sung F1 in `docs/audio-benchmark.md` for each affected ID, the pair and the other eight. Verify pooled scores against the private counts and identify songs only by ID.

## 4. Compare tuning during frequency analysis

- [x] 4.1 Try tuning the chord analysis directly on the original tracks. Check the same generated notes, midpoint ties and bass roots.
- [x] 4.2 Compare keys, simplified and exact sung F1 and processing time with the pitch-shifted run on the same ten inputs. Record the results for the pair and the other eight.
