# Spec Delta

## ADDED Requirements

### Requirement: Recovered and extra lines
For each method, the benchmark SHALL count omitted lines restored in singing order, lines still missing and unwanted additions against the complete review. It SHALL report unwanted additions on complete inputs separately.

#### Scenario: Part of a chorus returns
- **WHEN** the input leaves out a four-line chorus and the method restores its first three lines in place
- **THEN** the report counts three recovered lines, one missing and no extra lines

#### Scenario: A complete song gains a chorus
- **WHEN** the input already has both choruses and the method adds a third four-line chorus
- **THEN** the complete-input report counts four extra lines

### Requirement: Words and chords on recovered lines
The benchmark SHALL report word errors on recovered lines separately for exact repeats and repeats with changed words. It SHALL score chord placement against the reviewed occurrence of each recovered line and keep the comparison of retained lines separate.

#### Scenario: The second pass changes a word and a chord
- **WHEN** the method restores the second pass in place, copies a word the singer changed and places the new chord on the right syllable
- **THEN** the report counts a recovered line, a word error on a varied repeat and a correctly placed chord
