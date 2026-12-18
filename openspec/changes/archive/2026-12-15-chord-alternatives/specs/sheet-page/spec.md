# Spec Delta

## ADDED Requirements

### Requirement: Chords to check
In edit mode, while the sheet has chords with alternatives, a note above the sheet SHALL say how many, and say to open one to try the others. It SHALL offer "Keep all", which drops the alternatives of every chord as one step to undo. While no chord has alternatives, the note SHALL NOT show.

#### Scenario: Seven chords to check
- **WHEN** the owner opens a sheet with 7 chords that have alternatives in edit mode
- **THEN** a note above the sheet says there are 7 chords to check, with "Keep all"

#### Scenario: Keeping all
- **WHEN** the owner selects "Keep all"
- **THEN** no chord is tinted, the note is gone, and undo brings both back

#### Scenario: The last one kept
- **WHEN** the owner keeps the only chord left with alternatives
- **THEN** the note is gone
