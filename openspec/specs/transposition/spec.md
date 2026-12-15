# transposition Specification

## Purpose
Guesses a chord sheet's key, lists the keys it can move to, and moves its chords to a new key, spelled as that key spells them.

## Requirements

### Requirement: Guessing the key
A sheet's key SHALL be guessed from its chords, as a tonic and major or minor. Held and optional chords SHALL count like any other. The guess SHALL keep the sheet's own spelling of the tonic.

#### Scenario: Major sheet
- **WHEN** the key of "Amazing Grace" with the chords G, G7, C, D and Em is guessed
- **THEN** the key is G major

#### Scenario: Spelling is kept
- **WHEN** a sheet with the chords G#, C#, D# and Fm is guessed
- **THEN** the key is G# major, not Ab major

#### Scenario: Minor sheet
- **WHEN** "Greensleeves" with the chords Em, G, D, Bm, C and B7 is guessed
- **THEN** the key is E minor

### Requirement: Keys to move to
The keys to move to SHALL be one per pitch, spelled with the fewer sharps or flats. Where both spellings have six, both SHALL be listed. A major sheet SHALL list major keys and a minor sheet minor keys.

#### Scenario: Major keys
- **WHEN** the keys for a major sheet are listed
- **THEN** they are C, Db, D, Eb, E, F, F# and Gb, G, Ab, A, Bb and B

#### Scenario: Minor keys
- **WHEN** the keys for a minor sheet are listed
- **THEN** they are Cm, C#m, Dm, D#m and Ebm, Em, Fm, F#m, Gm, G#m, Am, Bbm and Bm

### Requirement: Moving chords to a key
Moving a sheet to a key SHALL move each chord's root and bass by the same interval as the key. They SHALL be spelled as the new key spells them. A chord's suffix and mark SHALL stay as they are. A chord's alternatives SHALL move the same way, and their likelihoods SHALL stay as they are.

#### Scenario: Flats in a flat key
- **WHEN** a sheet in G with the chords G, Cmaj7, D and Em is moved to Bb
- **THEN** its chords are Bb, Ebmaj7, F and Gm

#### Scenario: Bass moves too
- **WHEN** a sheet in G with the chord G/B is moved to A
- **THEN** the chord is A/C#

#### Scenario: Held chord
- **WHEN** a sheet in G with a held C is moved to A
- **THEN** it has a held D

#### Scenario: Alternatives move too
- **WHEN** a sheet in C with a G at 0.52, with the alternatives C at 0.31 and Em at 0.12, is moved to D
- **THEN** the chord is an A at 0.52, with the alternatives D at 0.31 and F#m at 0.12

### Requirement: Stepping by a semitone
A step up or down SHALL move the sheet one semitone, to the listed key at that pitch. Where two keys are listed, a step SHALL land on F# for major and Ebm for minor.

#### Scenario: Step onto the tie
- **WHEN** a sheet in G is moved one step down
- **THEN** it is in F#

#### Scenario: Minor step onto the tie
- **WHEN** a sheet in Em is moved one step down
- **THEN** it is in Ebm

### Requirement: Respelling
Moving a sheet to the key it is already in, spelled another way, SHALL respell its chords without moving them.

#### Scenario: G# to Ab
- **WHEN** a sheet in G# with the chords G#, C#, D# and Fm is moved to Ab
- **THEN** its chords are Ab, Db, Eb and Fm

### Requirement: Set key before the guess
A sheet's key SHALL be the key set in it. Only a sheet without a set key SHALL have its key guessed from its chords. A set key SHALL stay after the chords change.

#### Scenario: Set key wins
- **WHEN** a sheet whose chords are guessed as G major has the key E minor set
- **THEN** its key is E minor

#### Scenario: Chords change
- **WHEN** a sheet with the key G set gets the chords of another song in A
- **THEN** its key is still G

### Requirement: Set key moves with the chords
Moving a sheet with a set key to another key SHALL set the new key too. A sheet without a set key SHALL still have none after a move.

#### Scenario: Moving a set key
- **WHEN** a sheet with the key G set is moved to A
- **THEN** its chords are in A, and its set key is A

#### Scenario: No set key
- **WHEN** a sheet without a set key is moved from G to A
- **THEN** it still has no set key, and its key is guessed as A

### Requirement: Shapes for a capo
The shapes for a capo on a fret SHALL be the key that many semitones below the key that sounds, spelled as the keys to move to spell it. Where two keys are listed, it SHALL be F# for major and Ebm for minor, as for a step. The chords SHALL be moved to the shapes as they are moved to any key.

#### Scenario: Capo 3 in Bb
- **WHEN** the shapes for capo 3 on a sheet in Bb with the chords Bb, Eb and F are worked out
- **THEN** they are in G, and the chords are G, C and D

#### Scenario: Shapes on the tie
- **WHEN** the shapes for capo 4 on a sheet in Bb are worked out
- **THEN** they are in F#
