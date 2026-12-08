# photo-benchmark Specification

## Purpose

Scores photo import answers against the photo test set, so a change to the model, the prompt or the photos shows as a number that went up or down.

## Requirements

### Requirement: A score from 0 to 100
Each answer SHALL get a score of 100 × (1 − cost of its mistakes / cost of an empty answer), kept between 0 and 100. The answer SHALL be read as the app reads it, and compared with the song's expected sheet.

#### Scenario: A perfect answer
- **WHEN** an answer gives exactly the expected sheet
- **THEN** its score is 100

#### Scenario: Worse than nothing
- **WHEN** an answer's mistakes cost more than an empty answer would
- **THEN** its score is 0

### Requirement: Words are hit or miss
Words SHALL be compared without the punctuation around them, and line breaks SHALL NOT change which words match. A word that is wrong, missing or extra SHALL cost 1. A word that matches but differs in its punctuation or case SHALL cost 0.25.

#### Scenario: A misread word
- **WHEN** the expected line is "Amazing grace, how sweet" and the answer is "Amazing grace, how sweat"
- **THEN** the mistakes cost 1

#### Scenario: Only the punctuation differs
- **WHEN** the expected line is "Amazing grace, how sweet" and the answer is "Amazing grace how sweet"
- **THEN** the mistakes cost 0.25

### Requirement: Chords are hit or miss
Chords SHALL be compared by name as the chord sheet model writes them, so two spellings of the same chord match. A chord that is wrong, missing or extra SHALL cost 2. A chord with the right name on another syllable of the same line SHALL cost 1.

#### Scenario: A wrong chord
- **WHEN** the expected line is "A[D]mazing [G]grace" and the answer is "A[D]mazing [Em]grace"
- **THEN** the mistakes cost 2

#### Scenario: A chord one syllable late
- **WHEN** the expected line is "A[D]mazing [G]grace" and the answer is "Ama[D]zing [G]grace"
- **THEN** the mistakes cost 1

### Requirement: Structure counts
A section break that is missing or extra SHALL cost 1. A line break in another place SHALL cost 0.25. A section label that differs SHALL cost 0.25. A title that differs SHALL cost 1.

#### Scenario: Two sections as one
- **WHEN** the expected sheet has two sections without labels, and the answer has the same lines in one section
- **THEN** the mistakes cost 1

### Requirement: Points lost by kind
Each score SHALL show how many points each kind of mistake took: words, punctuation, chord names, chord places, sections, line breaks, labels and the title.

#### Scenario: Only chords wrong
- **WHEN** an answer's only mistakes are chords on the wrong syllable
- **THEN** all its lost points are shown under chord places

### Requirement: Answers as users get them
The script SHALL shrink the photos as the app does and send them to a deployment's benchmark endpoint, so a score is what users of that deployment get.

#### Scenario: A large photo
- **WHEN** a song's photo is larger than the app sends
- **THEN** the endpoint gets it at the size and quality the app would send

### Requirement: Runs per deployment
A run SHALL take one deployment, production unless another URL is given, and one photo variant of the test set. It SHALL read each song three times, and report each song's mean score and range, the mean of the song scores, and the worst song. A reading that fails SHALL be kept with its error, left out of the scores, and counted in the report.

#### Scenario: The baseline
- **WHEN** the script runs against production on the raw photos
- **THEN** each song is read three times, and the report gives each song's mean and range, the overall mean and the worst song

#### Scenario: A preview
- **WHEN** the script is given the URL of a pull request's preview
- **THEN** the songs are read by that preview, with the preview's key

### Requirement: A refused key stops the run
Before a run starts, the script SHALL check the key with the deployment without calling the model, and SHALL NOT start when the key is refused. When the key is refused during a run, the run SHALL stop and keep what it already wrote.

#### Scenario: A wrong key
- **WHEN** the script is given a key the deployment refuses
- **THEN** it stops with an error before writing a run, and no model is called

#### Scenario: Refused during a run
- **WHEN** the key is refused after some songs were read
- **THEN** the run stops, and the songs read so far stay in the run

### Requirement: Cost and time apart from the score
A run SHALL report the cost of each song as the endpoint gives it, and the time from sending the photos to the answer. They SHALL NOT change the score.

#### Scenario: A slow answer
- **WHEN** two answers are the same, and one took twice as long
- **THEN** both get the same score

### Requirement: Lyrics stay private
The sheets the endpoint returned and each song's results SHALL be kept in the private test set. This repo SHALL get only counts, with each song named by its sheet id.

#### Scenario: The summary in this repo
- **WHEN** a run's results are added to this repo
- **THEN** they hold scores, points lost, cost and time per sheet id, and no titles or lyrics

### Requirement: One song
A run SHALL read only one song when given its sheet id, three times like any song. Its results SHALL be kept apart from a run of the whole test set. An id that no song has SHALL stop the script before it writes a run or calls the endpoint.

#### Scenario: A quick check
- **WHEN** the script is given a preview's URL and one song's sheet id
- **THEN** only that song is read, three times, and a full run of the same day can still be written

#### Scenario: An unknown id
- **WHEN** the script is given a sheet id that no song in the test set has
- **THEN** it stops with an error, writes no run, and no model is called
