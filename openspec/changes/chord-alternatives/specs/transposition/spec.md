# Spec Delta

## MODIFIED Requirements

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
