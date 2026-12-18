# Spec Delta

## ADDED Requirements

### Requirement: Highlighted chords
A chord with alternatives SHALL show highlighted, with a warm tint behind its label, in the active section and in the others. A chord without alternatives SHALL show as before. A screen reader SHALL announce that other chords are likely there.

#### Scenario: One chord to check
- **WHEN** a sheet has a G with the alternatives C and Em, and a D without alternatives
- **THEN** the G is tinted and the D is not

### Requirement: Likely here
When the chord input opens on a chord with alternatives, it SHALL show a row "Likely here" with the chord and its alternatives, the most likely first, each with how likely it is as a whole percentage. The chord on the letter SHALL be marked as chosen. A chord without alternatives SHALL NOT show the row.

#### Scenario: Opening a highlighted chord
- **WHEN** the user opens a G at 0.52 with the alternatives C at 0.31 and Em at 0.12
- **THEN** the row "Likely here" shows "G 52%", "C 31%" and "Em 12%", with G marked as chosen

### Requirement: Trying an alternative
A click or tap on an alternative SHALL make it the chord on the letter, with the chord's mark kept, and the chord it replaced SHALL become an alternative, with its likelihood. The row SHALL keep its order, and the mark SHALL move to the new chord. The chord SHALL stay highlighted, and the input SHALL stay open on the new chord. The arrow keys SHALL choose an alternative, and Enter SHALL then pick it. Each pick SHALL be one step to undo.

#### Scenario: Trying C
- **WHEN** the user opens a highlighted G and taps "C" in "Likely here"
- **THEN** C sits on the letter, still tinted, the input is open on C, and the row still shows "G 52%", "C 31%" and "Em 12%", with C marked as chosen

#### Scenario: Back to the first guess
- **WHEN** the user then taps "G"
- **THEN** G sits on the letter again, and G is marked as chosen

#### Scenario: Done after trying
- **WHEN** the user taps "C" on a highlighted G and then presses Done
- **THEN** C sits on the letter, still tinted, with G and Em as its alternatives

#### Scenario: Mark kept
- **WHEN** the user opens a held G and picks "C"
- **THEN** a held C sits on the letter

### Requirement: Typing over a highlighted chord
When the user types a different chord over a chord with alternatives, the chord input's preview SHALL say that the alternatives go, as "Changes G to Am and drops the other chords". Done SHALL then change the chord and drop its alternatives, as one step to undo.

#### Scenario: Typing Am over a highlighted G
- **WHEN** the user opens a highlighted G and types "Am"
- **THEN** the preview says "Changes G to Am and drops the other chords"

#### Scenario: Done after typing
- **WHEN** the user then presses Done
- **THEN** Am sits on the letter without a tint, and undo brings back the G with its alternatives

### Requirement: Keeping a chord
On a chord with alternatives, the chord input SHALL offer "Keep" with the chord, such as "Keep C". It SHALL drop the chord's alternatives, so the chord is no longer highlighted, and close the input, as one step to undo.

#### Scenario: Keeping C
- **WHEN** the user picks "C" on a highlighted G and then selects "Keep C"
- **THEN** C sits on the letter without a tint, and opening it again shows no "Likely here"

#### Scenario: Undo a keep
- **WHEN** the user keeps a chord and then undoes
- **THEN** the chord is tinted again and has its alternatives back
