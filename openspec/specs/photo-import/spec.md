# photo-import Specification

## Purpose
Reads photos of a song from a songbook into a chord sheet on the server: the endpoint, who can use it, the model behind it and what is kept.

## Requirements

### Requirement: Photos in, chord sheet out
`POST /api/photo-import` SHALL take one or more photos of one song, in page order, and answer with a chord sheet: its content, and the title and artist when the photos give them. The content SHALL be a valid chord sheet.

#### Scenario: A song read
- **WHEN** a signed-in person sends the photos of a song
- **THEN** the answer is the song's chord sheet, with the title from the page

### Requirement: No sheet is created
Reading photos SHALL NOT create or change a sheet. The browser creates the sheet with what it gets back.

#### Scenario: Library unchanged
- **WHEN** a person reads photos and does nothing with the answer
- **THEN** their library has the same sheets as before

### Requirement: The model's answer stays on the server
The answer SHALL hold only the chord sheet, its title and its artist. The text the model wrote SHALL NOT reach the browser.

#### Scenario: Only the sheet
- **WHEN** photos are read
- **THEN** the answer has no field with the model's text

### Requirement: Signed in only
Only a signed-in person SHALL be able to read photos. A request without a session SHALL be refused, and the model SHALL NOT be called.

#### Scenario: Not signed in
- **WHEN** a request without a session sends photos
- **THEN** it is refused as not signed in, and no model is called

### Requirement: A request that goes away stops the reading
When the browser's request ends before the answer, the call to the model SHALL stop.

#### Scenario: Dialog closed
- **WHEN** the browser stops a request while the model is still reading
- **THEN** the call to the model is stopped

### Requirement: The photos are not kept
The photos and the model's answer SHALL NOT be stored, neither by the site nor by the gateway between the site and the model.

#### Scenario: Gateway without logs
- **WHEN** photos are read
- **THEN** the gateway's logs hold no record of the request or the answer

### Requirement: A fake model for local use and tests
Local dev and the CI pipeline SHALL use a fake model that answers with a public-domain song. They SHALL NOT call the real model. Production and previews SHALL call the real model, each with its own API key.

#### Scenario: End-to-end test
- **WHEN** the end-to-end tests read photos
- **THEN** they get the fake model's song, and no real model is called

### Requirement: At most 10 photos
`POST /api/photo-import` SHALL refuse a request with more than 10 photos, and the model SHALL NOT be called.

#### Scenario: Eleven photos
- **WHEN** a signed-in person sends 11 photos
- **THEN** the request is refused, and no model is called

### Requirement: An endpoint for the benchmark
`POST /api/benchmark/photo-import` SHALL read photos as `/api/photo-import` does, with the same model and the same reading of its answer. It SHALL answer with the chord sheet, its title and its artist, and the model that answered, the tokens it took and their cost at list prices. The text the model wrote SHALL NOT be in the answer.

#### Scenario: A song read for the benchmark
- **WHEN** the benchmark sends the photos of a song with the right key
- **THEN** the answer is the chord sheet that `/api/photo-import` would give, with the model, the tokens and the cost

### Requirement: Only with the benchmark key
The benchmark endpoint SHALL take only requests that carry the deployment's benchmark key. Any other request SHALL be refused as not allowed, and the model SHALL NOT be called. A session SHALL NOT be enough. When the deployment has no key, every request SHALL be refused.

#### Scenario: Signed in, but no key
- **WHEN** a signed-in browser sends photos to the benchmark endpoint without the key
- **THEN** the request is refused, and no model is called

#### Scenario: No key set
- **WHEN** a deployment without a benchmark key gets a request with any key
- **THEN** the request is refused, and no model is called

### Requirement: The same limits
The benchmark endpoint SHALL refuse more than 10 photos without calling the model, and SHALL stop the call to the model when the request ends before the answer, as `/api/photo-import` does.

#### Scenario: Eleven photos
- **WHEN** the benchmark sends 11 photos with the right key
- **THEN** the request is refused, and no model is called

### Requirement: One key per environment, set by a script
Production and the preview SHALL each have their own benchmark key. A script SHALL set a new key for one environment with the owner's Cloudflare login and show it once. The old key SHALL stop working when a new one is set.

#### Scenario: A new key
- **WHEN** the owner sets a new key for the preview
- **THEN** the preview takes the new key and refuses the old one, and production is unchanged

### Requirement: Claude or GPT
Each deployment SHALL read photos with one real model, Claude or GPT, as its configuration says. Both SHALL answer in the photo answer format, through the gateway.

#### Scenario: A preview on GPT
- **WHEN** a preview set to GPT reads photos
- **THEN** GPT reads them, and the benchmark endpoint names it as the model that answered

### Requirement: A GPT refusal is an error
When GPT refuses to read photos, the request SHALL fail with an error. No other model SHALL be called.

#### Scenario: GPT refuses
- **WHEN** GPT refuses to read a song's photos
- **THEN** the request fails with an error, and no other model is called
