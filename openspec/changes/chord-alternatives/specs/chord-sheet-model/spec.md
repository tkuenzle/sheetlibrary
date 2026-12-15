# Spec Delta

## ADDED Requirements

### Requirement: Chord alternatives
A chord MAY hold alternatives: one or more other chords that are likely at its spot, each a root with an optional suffix and bass, in canonical form, and how likely it is. A chord with alternatives SHALL also hold how likely it is itself. A likelihood SHALL be a number from 0 to 1. A chord without alternatives SHALL be stored without them and without a likelihood, and the content's version SHALL still be 1.

#### Scenario: Alternatives stored
- **WHEN** a G is stored with the likelihood 0.52 and the alternatives C at 0.31 and Em at 0.12
- **THEN** it holds the root "G", its likelihood, and the two alternatives with theirs, and the content's version is still 1

#### Scenario: A chord without alternatives
- **WHEN** a D is stored without alternatives
- **THEN** it holds the root "D" and nothing about alternatives or likelihood

### Requirement: Checking alternatives
Checking a sheet SHALL report a chord whose alternatives are empty, whose likelihood is missing while it has alternatives or present while it has none, or whose likelihood isn't a number from 0 to 1. It SHALL report an alternative that isn't in canonical form, has a mark or a likelihood outside 0 to 1, or is the same chord as the chord itself or as another of its alternatives.

#### Scenario: Problems with alternatives
- **WHEN** a sheet has a chord G with the alternatives G and Cmin, and a chord D with a likelihood but no alternatives
- **THEN** a problem is reported for each of them, each with where it is

#### Scenario: Valid alternatives
- **WHEN** a sheet has a held G at 0.52 with the alternatives C at 0.31 and Em at 0.12
- **THEN** no problems are reported
