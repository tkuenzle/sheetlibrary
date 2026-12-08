# Spec Delta

## ADDED Requirements

### Requirement: One song
A run SHALL read only one song when given its sheet id, three times like any song. Its results SHALL be kept apart from a run of the whole test set. An id that no song has SHALL stop the script before it writes a run or calls the endpoint.

#### Scenario: A quick check
- **WHEN** the script is given a preview's URL and one song's sheet id
- **THEN** only that song is read, three times, and a full run of the same day can still be written

#### Scenario: An unknown id
- **WHEN** the script is given a sheet id that no song in the test set has
- **THEN** it stops with an error, writes no run, and no model is called
