# Spec Delta

## ADDED Requirements

### Requirement: Audio import deployments
The deploy pipeline SHALL deploy the audio service to Modal. All pull request previews SHALL use one shared preview app. A merge to `main` SHALL deploy to a separate production app. Preview credentials SHALL NOT allow changes to the production app.

#### Scenario: Two previews
- **WHEN** two pull requests have preview sites
- **THEN** both sites send audio imports to the same preview app and neither deployment changes the production app

#### Scenario: Audio service change merged
- **WHEN** a change to the audio service is merged to `main`
- **THEN** the production site uses the merged service without a manual deploy
