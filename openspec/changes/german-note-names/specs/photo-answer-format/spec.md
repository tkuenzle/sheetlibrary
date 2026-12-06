# Spec Delta

## ADDED Requirements

### Requirement: German note names
The prompt SHALL ask for chords in English note names. On a page that uses German note names, it SHALL ask the model to translate them: `H` to `B`, `B` to `Bb`, `-is` to `#`, `-es` and `-s` to `b`, and a lowercase chord to a minor chord, with a lowercase bass as only a note. The reader SHALL still read only English note names.

#### Scenario: The prompt's translations
- **WHEN** the German names the prompt gives as examples, such as `H7`, `Fis`, `Es`, `B`, `fis7` and `a/e`, are translated as it says
- **THEN** each gives a chord the reader reads: B7, F#, Eb, Bb, F#m7 and Am/E

#### Scenario: A name the model leaves
- **WHEN** an answer has the line `[H7]la`
- **THEN** the line is "la", with no chord
