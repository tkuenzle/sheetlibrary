# Spec Delta

## MODIFIED Requirements

### Requirement: New sheet
"New sheet" SHALL open a menu with four ways to add a sheet: "Write a new sheet", "From photos…", "From Ultimate Guitar…" and "From a recording…". "Write a new sheet" SHALL create a sheet titled "Untitled" with no lyrics, and open it in the editor at `/sheets/:id/edit` with the title field open and "Untitled" selected. A reload of that sheet SHALL NOT open the field again.

#### Scenario: Starting a sheet
- **WHEN** a person selects "New sheet", then "Write a new sheet"
- **THEN** the editor opens with the heading "Untitled", and the library lists "Untitled"

#### Scenario: Naming a new sheet
- **WHEN** a person selects "New sheet", then "Write a new sheet", types "Amazing Grace" and presses Enter
- **THEN** the heading reads "Amazing Grace"

### Requirement: No sheets yet
A person without sheets SHALL see "Add your first sheet" instead of the list, with the four ways as cards: "Write it", "From photos", "From Ultimate Guitar" and "From a recording", each with a line that says what it does. Each card SHALL do what the same way in the "New sheet" menu does.

#### Scenario: First sign-in
- **WHEN** a person who has no sheets opens the library
- **THEN** the page says "Add your first sheet" and shows the cards "Write it", "From photos", "From Ultimate Guitar" and "From a recording"

#### Scenario: Writing the first sheet
- **WHEN** a person who has no sheets selects the card "Write it"
- **THEN** the editor opens with the heading "Untitled" and the title field open

## ADDED Requirements

### Requirement: Import from a recording
"From a recording…" SHALL open "Import from a recording". The dialog SHALL ask only for one MP3 and the lyrics. A line under the lyrics field SHALL ask to write out repeats as they are sung. Import SHALL require both inputs.

#### Scenario: Ready to import
- **WHEN** a person picks an MP3 and pastes the lyrics
- **THEN** they can select "Import" without entering a title, artist or key

### Requirement: Progress during audio import
The dialog SHALL show the upload percentage, then the current step and total time since upload. The steps SHALL describe preparing the recording, separating the vocals, matching the lyrics, finding the beat, finding the chords and placing the chords. The dialog SHALL resume checking the same job after the phone wakes or the person returns from another app.

#### Scenario: Returning to the dialog
- **WHEN** a person locks the phone while the vocals are being separated and returns 102 seconds after upload while the chords are being found
- **THEN** the dialog shows "Finding the chords…" and "1:42"

### Requirement: Closing stops the audio import
Cancel, Escape or closing the dialog during upload or processing SHALL stop the upload or cancel the job and create no sheet.

#### Scenario: A late result
- **WHEN** a person selects "Cancel" and a result arrives as the dialog closes
- **THEN** the result is ignored and the library has no new sheet

### Requirement: Retrying audio import
If the recording could not be imported, the dialog SHALL stay open with the MP3 and lyrics, explain the failure and allow another attempt.

#### Scenario: Processing failed
- **WHEN** processing fails and the person selects "Import" again
- **THEN** the same recording and lyrics are sent again

### Requirement: Opening the imported recording
On success the browser SHALL create a sheet with the title and artist from the MP3 tags when present, shortened to fit the 100-character limit, and open it at `/sheets/:id/edit`. Without a title it SHALL use "Untitled" and open the title field with "Untitled" selected.

#### Scenario: Tagged recording
- **WHEN** the MP3 has the title "Amazing Grace" and artist "Choir"
- **THEN** the editor opens the sheet with that title and artist and the title field closed

#### Scenario: No title tag
- **WHEN** the MP3 has no title tag
- **THEN** the editor opens with "Untitled" selected in the title field
