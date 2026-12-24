# audio-benchmark Specification

## Purpose

Measures how much work a recording import leaves for a musician and how often the editor helps fix a mistake.

## Requirements

### Requirement: Separate results for missing repeats
The benchmark SHALL report complete lyrics and missing repeats separately. For each omission it SHALL compare the retained sung lines with the same occurrences in the complete run, using the same reviewed reference. It SHALL report the change in chord and placement scores on those lines.

#### Scenario: A repeat throws off the next verse
- **WHEN** leaving out a chorus moves two changes in the next verse
- **THEN** the comparison shows the two misplaced changes and charges nothing for chords on the omitted lines

### Requirement: Simplified and exact chords
Both scores SHALL accept equivalent note spellings and chord aliases. The exact score SHALL compare root, full suffix and bass. The simplified score SHALL ignore bass and extensions while retaining the underlying chord, including diminished, augmented and suspended forms.

#### Scenario: A simpler accompaniment
- **WHEN** the reference calls for G7, Am7 and C/E and the import gives G, Am and C
- **THEN** all three match only in the simplified score

#### Scenario: Different triads
- **WHEN** the import gives Dm for Ddim, C for Caug and A for Asus4
- **THEN** neither score accepts any of the three

### Requirement: Chord changes in playing order
For each score the benchmark SHALL match changes one to one in order, including instrumental passages. It SHALL measure recognition independently of syllable placement and count wrong, missing and extra chords separately.

Scoring and the review comparison SHALL count a held chord once on each side, even across breaks and sections. Start again only after a skipped passage. Use the first position and apply each score's chord rule. Count every highlight toward review effort.

#### Scenario: The same accompaniment written two ways
- **WHEN** the sheet has D D A and the import has D A A in one instrumental
- **THEN** both have two changes in order and the comparison skips the passage

#### Scenario: A chord continues across lines and sections
- **WHEN** D ends the intro, starts the verse and appears again on its second line without a chord change
- **THEN** D counts once, in the intro, and an import that writes it only there has no error

#### Scenario: A missing change
- **WHEN** the reference has C, G, Am, F and the import gives C, Am, F
- **THEN** three changes match and one is missing

#### Scenario: A wrong change and an extra one
- **WHEN** the reference has C, G, F and the import gives C, D, F, Am
- **THEN** D counts as one wrong chord and Am as one extra

### Requirement: Changes just across a break
Changes next to a break that appear in the same order just across its boundary SHALL count as right on the reference's side, in either direction and for both chord scores. They SHALL NOT count as exactly placed or within one syllable. The report SHALL show how many changes crossed, by song and overall. Sung changes SHALL NOT match across a break.

#### Scenario: The last sung change lands in the break
- **WHEN** a verse changes from C to G on its last syllable before a break with Am and F, and the import ends the verse on C and gives the break G, Am, F
- **THEN** all four changes are right, one crossed without an exact placement, and none is wrong, missing or extra

#### Scenario: The first sung change lands in the break
- **WHEN** a break with Am and F leads into a verse that opens on C, and the import gives the break Am, F, C and no chord at the start of the verse
- **THEN** all three changes are right and one crossed

#### Scenario: Intro chords land on the first word
- **WHEN** the intro has A and D, and the import has no intro and puts A and D on the first syllable
- **THEN** both count as right instrumental changes that crossed, with none missing or extra

#### Scenario: Other chords in the break are missing
- **WHEN** the last sung change lands in the break and the import also leaves out two of the break's changes
- **THEN** one change crossed and two instrumental changes are missing

### Requirement: Sung and instrumental edits
For both chord scores, the report SHALL show right, wrong, missing and extra changes separately for sung lines and instrumental passages, by song and overall.

#### Scenario: A short intro and a wrong verse chord
- **WHEN** the import misses two intro chords and names one verse chord wrongly
- **THEN** the instrumental counts show two missing and the sung counts show one wrong

### Requirement: Placement on sung lines
For correctly recognized sung changes the benchmark SHALL report the shares on the exact syllable and within one syllable, including exact matches. For both chord scores it SHALL also report precision, recall and F1 for changes with the right chord on the exact syllable, using all scored imported and reference sung changes.

#### Scenario: One late and one extra
- **WHEN** both reference chords are recognized, one is a syllable late and a third chord is added
- **THEN** exact placement is 1/2 and within one syllable is 2/2, while combined precision is 1/3, recall is 1/2 and F1 is 40%

### Requirement: Uncertain passages
The benchmark SHALL exclude passages marked unsure from musical quality and error detection scores and report the number of skipped reference and imported chords. All imported chords and highlights SHALL still count toward review effort.

#### Scenario: An uncertain intro
- **WHEN** both imported chords of an uncertain two-chord intro are highlighted and eight other chords are unmarked
- **THEN** the highlight rate is 20%, two chords on each side are reported as skipped and only the remaining eight imported chords are judged

### Requirement: How well highlights find mistakes
The benchmark SHALL report the share of imported chords highlighted by the app, the share of wrong or extra chords highlighted, and the error rates among highlighted and unmarked chords. It SHALL keep missing changes and placement errors separate from wrong or extra chord names.

#### Scenario: One missed warning
- **WHEN** 20 chords include four wrong names, and five highlights catch three of them
- **THEN** 25% are highlighted, 75% of mistakes are caught, 3/5 highlights need correction and 1/15 unmarked chords is wrong

### Requirement: Alternatives at the imported change
For wrong names paired with a reference change, the benchmark SHALL report how often either of the two alternatives matches and how often that match is offered on a highlighted chord. Both rates SHALL use all such wrong names as their denominator.

#### Scenario: A correct alternative is hidden
- **WHEN** two wrong names both have the correct alternative and only one is highlighted
- **THEN** the alternative is available in the guesses for 2/2 and offered in the editor for 1/2

### Requirement: Compare review effort
The benchmark SHALL use saved guesses to report how many mistakes would be caught at highlight budgets of 10%, 15%, 20%, 25% and 30%, separately from the app's configured threshold.

#### Scenario: Compare thresholds on one import
- **WHEN** a reviewer compares all five budgets for a saved run
- **THEN** the report uses the same imported changes for each budget without a new GPU job

### Requirement: Results and running costs
The report SHALL show scores by song and overall, with changes from the previous comparable run. It SHALL report failures, GPU time, estimated cost and elapsed time separately from musical scores.

#### Scenario: The same answer takes longer
- **WHEN** a second run gives the same sheet and guesses in twice the time
- **THEN** the report shows unchanged quality scores and the longer elapsed time

### Requirement: Keep the original scores
The benchmark SHALL save the original scores and the version of the scoring rules in `summary.json` beside `run.json`.

#### Scenario: The scoring rules change
- **WHEN** a saved run is scored again with new rules
- **THEN** the new scores are reported and both original files stay unchanged

### Requirement: Beat-level evidence
Each successful job SHALL save the chord chosen for each beat, the bar lines and the time of each sung letter in the private run.

#### Scenario: Check a passage later
- **WHEN** a reviewer asks which heard changes an instrumental passage left out
- **THEN** the saved run answers it without a new GPU job

### Requirement: Private recordings and results
Recordings, lyrics, reviewed sheets, guesses and detailed results SHALL stay in the private dataset. Public summaries SHALL contain only measurements and identify songs by sheet ID.

#### Scenario: Share a comparison
- **WHEN** a run summary is prepared for the public repository
- **THEN** it contains measurements by sheet ID without titles, lyrics, audio or sheet contents

### Requirement: Recovered and extra lines
For each method, the benchmark SHALL count omitted lines restored in singing order, lines still missing and unwanted additions against the complete review. It SHALL report unwanted additions on complete inputs separately.

#### Scenario: Part of a chorus returns
- **WHEN** the input leaves out a four-line chorus and the method restores its first three lines in place
- **THEN** the report counts three recovered lines, one missing and no extra lines

#### Scenario: A complete song gains a chorus
- **WHEN** the input already has both choruses and the method adds a third four-line chorus
- **THEN** the complete-input report counts four extra lines

### Requirement: Words and chords on recovered lines
The benchmark SHALL report word errors on recovered lines separately for exact repeats and repeats with changed words. It SHALL score chord placement against the reviewed occurrence of each recovered line and keep the comparison of retained lines separate.

#### Scenario: The second pass changes a word and a chord
- **WHEN** the method restores the second pass in place, copies a word the singer changed and places the new chord on the right syllable
- **THEN** the report counts a recovered line, a word error on a varied repeat and a correctly placed chord
