# Spec Delta

## MODIFIED Requirements

### Requirement: Chord changes in playing order
For each score the benchmark SHALL match changes one to one in order, including instrumental passages. It SHALL measure recognition independently of syllable placement and count wrong, missing and extra chords separately.

Scoring and the review comparison SHALL count a held chord once on each side, even across breaks and sections. Start again only after a skipped passage. Use the first position and apply each score's chord rule. Count every highlight toward review effort.

#### Scenario: The same accompaniment written two ways
- **WHEN** the sheet has D D A and the import has D A A in one instrumental
- **THEN** both have two changes in order and the comparison skips the passage

#### Scenario: A chord continues across lines and sections
- **WHEN** D ends the intro, starts the verse and appears again on its second line without a chord change
- **THEN** D counts once, in the intro, and an import that writes it only there has no error

#### Scenario: A missing change
- **WHEN** the reference has C, G, Am, F and the import gives C, Am, F
- **THEN** three changes match and one is missing

#### Scenario: A wrong change and an extra one
- **WHEN** the reference has C, G, F and the import gives C, D, F, Am
- **THEN** D counts as one wrong chord and Am as one extra

## ADDED Requirements

### Requirement: Changes just across a break
Changes next to a break that appear in the same order just across its boundary SHALL count as right on the reference's side, in either direction and for both chord scores. They SHALL NOT count as exactly placed or within one syllable. The report SHALL show how many changes crossed, by song and overall. Sung changes SHALL NOT match across a break.

#### Scenario: The last sung change lands in the break
- **WHEN** a verse changes from C to G on its last syllable before a break with Am and F, and the import ends the verse on C and gives the break G, Am, F
- **THEN** all four changes are right, one crossed without an exact placement, and none is wrong, missing or extra

#### Scenario: The first sung change lands in the break
- **WHEN** a break with Am and F leads into a verse that opens on C, and the import gives the break Am, F, C and no chord at the start of the verse
- **THEN** all three changes are right and one crossed

#### Scenario: Intro chords land on the first word
- **WHEN** the intro has A and D, and the import has no intro and puts A and D on the first syllable
- **THEN** both count as right instrumental changes that crossed, with none missing or extra

#### Scenario: Other chords in the break are missing
- **WHEN** the last sung change lands in the break and the import also leaves out two of the break's changes
- **THEN** one change crossed and two instrumental changes are missing
