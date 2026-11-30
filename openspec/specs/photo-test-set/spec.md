# photo-test-set Specification

## Purpose

Keeps real songbook photos, each song with the sheet it should give, in a private repo, so changes to photo import can be measured on real songs.

## Requirements

### Requirement: One folder per song
The test set SHALL hold one folder per song, with the song's photos as taken and its expected sheet. The photos SHALL be copied byte for byte, numbered in page order.

#### Scenario: A song with three pages
- **WHEN** a song is added from a sheet id and three photos, given in page order
- **THEN** its folder holds the expected sheet and the three photos as `01`, `02` and `03`, each identical to the file given

### Requirement: Many songs at once
The script SHALL also add every song in a folder, which holds one folder per sheet id with that song's photos. The photos SHALL be in page order by file name, with numbers in a name compared as numbers. Hidden files SHALL be skipped. A folder or song that can't be added SHALL be reported, and the other songs SHALL still be added.

#### Scenario: Two songs
- **WHEN** the script is given a folder with the folders `k3X9vQ2mLp7a`, holding `page1.jpg`, `page2.jpg` and `page10.jpg`, and `Zq81mmNb0x_c`, holding `page1.jpg`
- **THEN** both songs are added, the first with its photos in the order page 1, 2, 10

#### Scenario: One folder that isn't a sheet id
- **WHEN** the folder also holds a folder named `drafts`
- **THEN** `drafts` is reported as not a sheet id, and the other songs are added

### Requirement: Hidden characters are flagged
The script SHALL warn about invisible characters, such as a soft hyphen or a zero-width space, and about letters from another script inside a word in Latin letters, such as a Cyrillic е, in a song's title, artist, section labels and lyrics, and show where each one is. It SHALL still add the song as stored, so the sheet can be fixed in the library and added again. A song's folder name SHALL leave them out.

#### Scenario: Soft hyphen in the title
- **WHEN** a song titled "S grööschte" with a soft hyphen between "gröösch" and "te" is added
- **THEN** it is added in the folder `s-grooschte`, and the script warns about a soft hyphen in the title, after "gröösch"

#### Scenario: Cyrillic letter in a word
- **WHEN** a line holds "Wäärеd" with a Cyrillic е
- **THEN** the script warns about a Cyrillic е in that line, after "Wäär"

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
