# Spec Delta

## ADDED Requirements

### Requirement: Repeats the lyrics leave out
When the lyrics have at least two sections, the import SHALL look in the recording for passages of two or more consecutive lines that are sung again but not written out. It SHALL add each one it finds where it is sung, with the supplied words and its own chords. It SHALL keep every supplied line in order.

#### Scenario: A chorus written once
- **WHEN** the lyrics have a verse, a chorus and a second verse, and the recording repeats the chorus after the second verse
- **THEN** the sheet ends with a second chorus with the same words and the chords heard on that pass

#### Scenario: Everything is written out
- **WHEN** the lyrics already contain every repeat
- **THEN** no lines are added

#### Scenario: No section breaks
- **WHEN** the lyrics have no blank lines or labels between sections
- **THEN** no lines are added

### Requirement: Say how to paste the lyrics
The import dialog SHALL ask for a blank line between sections and say that missing repeats are added when they are found.

#### Scenario: Before the import
- **WHEN** a person opens the dialog
- **THEN** the help under the lyrics field says both
