# Spec Delta

## ADDED Requirements

### Requirement: Recordings between semitones
Audio import SHALL round the recording's pitch to the nearest semitone in standard tuning, choosing the higher pitch at an exact tie. It SHALL apply the same correction to the sheet key, every chosen chord and both alternatives.

#### Scenario: Either side of the midpoint
- **WHEN** a C major recording is shifted sharp or flat by 45 cents
- **THEN** both imports keep C major
- **WHEN** the shift is 55 cents instead
- **THEN** the sharp recording gives Db major and the flat recording gives B major

#### Scenario: Exactly halfway
- **WHEN** a D major recording is exactly 50 cents sharp, with a D chord and alternatives G and A at a change
- **THEN** the sheet key is Eb major and the change reads Eb with alternatives Ab and Bb
