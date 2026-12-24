# audio-import Specification

## Purpose

Turns an uploaded recording and its lyrics into a chord sheet, with other likely chords where the reading is uncertain.

## Requirements

### Requirement: One MP3 and its lyrics
Audio import SHALL require one uploaded MP3 and the song's lyrics. It SHALL refuse recordings over 25 MB or longer than 10 minutes.

#### Scenario: Missing lyrics
- **WHEN** a person sends an MP3 without lyrics
- **THEN** no job starts

#### Scenario: Too long
- **WHEN** an 11-minute MP3 of 12 MB is sent with lyrics
- **THEN** the recording is refused

### Requirement: A job for the signed-in person
Only a signed-in person SHALL be able to start a job. Only that person SHALL be able to check its progress, get its result or cancel it. Cancelling SHALL stop the job.

#### Scenario: Someone else's job
- **WHEN** another signed-in person presents the first person's job token
- **THEN** they cannot see its progress or result, or stop the job

### Requirement: A result without a save
The job SHALL run on the server even when the browser stops checking. It SHALL report the current step until it finishes and return a valid chord sheet on success. The job SHALL NOT create a sheet in the library.

#### Scenario: The tab is gone
- **WHEN** the tab closes or reloads and the job finishes without the dialog
- **THEN** the library has no new sheet

### Requirement: Words and sections from the lyrics
The sheet SHALL keep the supplied words, parentheses and line breaks. A blank line SHALL start a new section. A line consisting of a label in square brackets SHALL start a section with that label. Other sections SHALL have no label.

#### Scenario: A labeled chorus
- **WHEN** the lyrics contain "Sing (with me)", a blank line, "[Chorus]" and "Sing again"
- **THEN** the first section has no label and reads "Sing (with me)", and the second is labeled "Chorus" and reads "Sing again"

### Requirement: Chords on syllables
The import SHALL pick a chord or no chord per beat, place a change during singing on the first letter of the syllable sung at that change, and set the sheet's key to the key found in the recording.

#### Scenario: A change within a word
- **WHEN** a song in G changes to D on the second syllable of "Amazing"
- **THEN** D sits on the "m" and the sheet has G set as its key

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

### Requirement: Instrumental passages
An intro, break or outro with chords and more than four seconds without singing SHALL form its own unlabeled section in playing order. The break SHALL be found even when the timing of a sung word stretches across it. A break inside a line's time SHALL go on the side of the line where most of its letters were sung. Its chord-only lines SHALL hold each change heard, with a held chord written once. Repeated passages SHALL be written out in full.

#### Scenario: Intro played twice
- **WHEN** the recording opens with two rounds of G, D, Em, C before the first verse
- **THEN** the first section contains both rounds in order without a repeat count, and the verse follows in its own section

#### Scenario: A break in a verse
- **WHEN** a break separates two lines of "Verse 1"
- **THEN** the lines after the break resume in an unlabeled section

#### Scenario: Two chords in a bar
- **WHEN** an intro plays C and F in one bar, then holds G for two bars
- **THEN** the intro reads C F G

#### Scenario: A word timed across a break
- **WHEN** the last word of a line is timed across a 20-second break
- **THEN** the break forms its own section after that line, and none of its chords sit on the word

### Requirement: Likely chords
For each chord, including instrumental chords, the service SHALL average each candidate's likelihood over the beats the chord spans. It SHALL return the chosen chord and the two most likely other chords with their original averages, without scaling the three to add up to one.

#### Scenario: The chosen chord is second
- **WHEN** the service picks G over two beats with G at 0.50 and 0.30, Em at 0.40 and 0.50, and C third at 0.07 and 0.09
- **THEN** it returns G at 0.40 as chosen, with Em at 0.45 and C at 0.08

### Requirement: Only uncertain chords are highlighted
The app SHALL keep the likelihood and both alternatives on the sheet only when the chosen chord's likelihood is below the app's configured threshold.

#### Scenario: Two sides of the threshold
- **WHEN** the threshold is 0.50 and two chosen chords have likelihoods of 0.40 and 0.50
- **THEN** only the first has alternatives and a likelihood, so only it is highlighted in the editor

### Requirement: Recording retention
Sheet Library SHALL keep no copy of the recording after processing. Modal may retain function inputs and outputs, including the recording and lyrics, for up to seven days.

#### Scenario: Completed import
- **WHEN** a recording has been imported
- **THEN** the library holds the sheet and no recording, and the service has no lasting copy of the audio beyond Modal's temporary retention

### Requirement: Local development and tests
Local development and automated tests SHALL use a fake audio service without calling the real models.

#### Scenario: End-to-end import
- **WHEN** the end-to-end tests import a recording
- **THEN** they can check progress and open a sheet without a GPU call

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
