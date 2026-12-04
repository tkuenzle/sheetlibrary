# Spec Delta

## ADDED Requirements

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
