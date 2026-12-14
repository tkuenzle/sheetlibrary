# Spec Delta

## ADDED Requirements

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
