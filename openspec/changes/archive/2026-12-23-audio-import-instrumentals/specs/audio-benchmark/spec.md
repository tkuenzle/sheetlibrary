## ADDED Requirements

### Requirement: Sung and instrumental edits
For both chord scores, the report SHALL show right, wrong, missing and extra changes separately for sung lines and instrumental passages, by song and overall.

#### Scenario: A short intro and a wrong verse chord
- **WHEN** the import misses two intro chords and names one verse chord wrongly
- **THEN** the instrumental counts show two missing and the sung counts show one wrong

### Requirement: Beat-level evidence
Each successful job SHALL save the chord chosen for each beat, the bar lines and the time of each sung letter in the private run.

#### Scenario: Check a passage later
- **WHEN** a reviewer asks which heard changes an instrumental passage left out
- **THEN** the saved run answers it without a new GPU job
