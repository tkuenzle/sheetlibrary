# Spec Delta

## Purpose

Keeps real songbook photos, each song with the sheet it should give, in a private repo, so changes to photo import can be measured on real songs.

## ADDED Requirements

### Requirement: One folder per song
The test set SHALL hold one folder per song, with the song's photos as taken and its expected sheet. The photos SHALL be copied byte for byte, numbered in page order.

#### Scenario: A song with three pages
- **WHEN** a song is added from a sheet id and three photos, given in page order
- **THEN** its folder holds the expected sheet and the three photos as `01`, `02` and `03`, each identical to the file given

### Requirement: The expected sheet is frozen
The expected sheet SHALL be the sheet as stored in production when the song is added. Later edits in the library SHALL NOT change it. Adding a song that is already in the test set SHALL replace its expected sheet with the sheet as it is now.

#### Scenario: Edited after it was added
- **WHEN** a song is added, and its sheet is edited in the library afterwards
- **THEN** the expected sheet in the test set stays as it was

#### Scenario: Added again
- **WHEN** a song that is already in the test set is added again
- **THEN** its folder is the same, and its expected sheet is the sheet as it is now

### Requirement: Production is only read
The script SHALL read production with a single query that reads one sheet by its id. It SHALL refuse an id that is not a valid sheet id, and send nothing.

#### Scenario: Invalid id
- **WHEN** the script is given the id `abc'; drop`
- **THEN** it stops with an error, and no query is sent

### Requirement: Photos go through Git LFS
The test set SHALL store photos with Git LFS. The script SHALL refuse to add a photo the test set would not store with Git LFS, and change nothing.

#### Scenario: A file type without an LFS rule
- **WHEN** the script is given a photo whose file type the test set doesn't track with Git LFS
- **THEN** it stops with an error, and the song's folder is unchanged

### Requirement: Nothing under copyright in this repo
This repo SHALL hold only the script. Photos, lyrics and sheets of the test set SHALL stay in the private test set.

#### Scenario: Tests of the script
- **WHEN** the script's tests need a sheet
- **THEN** they use a made-up or public-domain one
