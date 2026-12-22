# audio-test-set Specification

## Purpose

Keeps a playable sheet for each recording so different imports can be checked against the same performance.

## Requirements

### Requirement: Separate reference for each recording
The reviewer SHALL be able to start from a copy of a printed sheet, transpose it to the recording's key and save the preferred accompaniment independently of the photo test set. The reference SHALL include all repeats in playing order and instrumental passages.

#### Scenario: The recording adds a chorus
- **WHEN** the reviewer transposes a sheet from C to D, copies the chorus and adds an instrumental outro
- **THEN** the saved audio reference is in D with both choruses and the outro, and the photo reference stays as printed in C

#### Scenario: An instrumental follows the same changes as a verse
- **WHEN** the reviewer copies only the chords of a verse
- **THEN** the next section contains the same chords in order, without lyrics, and the verse stays intact

### Requirement: Review by ear
The reviewer SHALL be able to jump anywhere in the recording, replay a line at normal or reduced speed, add, remove, change and move chords, and mark uncertain passages without entering timestamps. The review SHALL hide model confidence and highlights.

#### Scenario: Jump out of a replay
- **WHEN** the reviewer jumps elsewhere in the song while replaying a passage
- **THEN** playback continues from the chosen point without stopping at the old passage boundary

#### Scenario: Correct a change within a word
- **WHEN** the reviewer replays a line slowly, changes G to G7, moves it to the next syllable and marks the following line unsure
- **THEN** the saved reference keeps G7 at that syllable and the uncertainty mark on the following line

### Requirement: Second review by ear
The reviewer SHALL be able to jump between disagreements and replay each passage with context from a saved run. The page SHALL hide the imported version until requested for that passage. Corrections and uncertainty marks SHALL leave the original review and run intact.

#### Scenario: Check a repeated line
- **WHEN** the reviewer replays the second occurrence, reveals the import, corrects a chord and goes to the next disagreement
- **THEN** the next import is hidden and saving keeps the correction in a separate copy

#### Scenario: Both sheets leave out the intro
- **WHEN** the reviewer adds an intro during the second review
- **THEN** an editable instrumental section appears before the first line even if the intro was absent from the disagreements

### Requirement: Two lyric inputs from one review
The test set SHALL derive complete lyrics from the reviewed sheet and allow selected occurrences of repeated lines or sections to be left out of a separate input. Each retained line SHALL refer to its original occurrence in the same reference.

#### Scenario: Leave out the middle chorus
- **WHEN** the reviewer selects the second of three choruses to omit
- **THEN** the complete lyrics still contain all three, and the shorter input keeps the first and third with their original chord positions available for scoring

### Requirement: Separate tuning and test songs
The test set SHALL keep recordings used for tuning apart from fresh songs reserved for independent testing. All lyric variants of a recording SHALL stay together.

#### Scenario: Another variant of a tuning song
- **WHEN** a missing-repeat input is made from a song used in the spike
- **THEN** both inputs belong to the tuning set
