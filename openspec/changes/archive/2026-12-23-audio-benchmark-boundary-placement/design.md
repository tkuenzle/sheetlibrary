# Design

## Context

`match` in `align.ts` puts changes into groups, one per instrumental gap and one per stretch of singing between breaks. It aligns each group on its own. `repeats` in `chords.ts` finds held chords and starts again at each section, break and skipped passage. The review comparison uses `repeats` too.

## Goals / Non-Goals

**Goals:**
- Keep the current alignment inside each group.
- Allow only matches at the edge of a break.

**Non-Goals:**
- Changing where the import places chords.
- Matching changes between sung lines on opposite sides of a break.

## Decisions

**Drop held chords first.** `repeats` stops restarting at sections and breaks. It still restarts after unsure or omitted passages. The comparison on retained lines skips all instrumentals, so there it also restarts at each break. Alternative: count a repeated symbol only when it matches. That would make the number of judged changes depend on the import.

**Match edges after the normal alignment.** At each boundary, compare the changes at the edge of the break with those at the edge of the sung line beside it, in both directions. Consider each run of equal chords that touches the boundary, if at least one of its reference changes is unmatched. Pair the run, align the rest of the two groups again, and keep the run that leaves the fewest edits, or the longest of equals. Each boundary is crossed in one direction only, so matches stay in playing order. This also covers a break that only one side has. If only the import has it, a crossing splits the sung group there. Alternative: one alignment over the whole song that allows crossings anywhere. In a trial on inputs with missing repeats it crossed 41 simplified and 31 exact chords, against 9 and 3 with the edge rule. False breaks are common there, so many of the extra crossings are probably chance matches.

**Accept some ties.** If edits stay equal, keep the crossing unless it takes an imported chord from a right match on its own sung line. On line 15 of `OjrfbVzess_1`, the late change had matched a later copy of the same chord in the break. The crossing moves the missing change into the break, where the import did skip chords.

**Count on the reference's side.** A sung reference change that crossed is recognized with no exact or within-one hit. An instrumental one is a right instrumental change and has no placement score, so a new `crossed` count covers both.

## Risks / Trade-offs

- [A false one-chord outro that repeats the last chord no longer counts as extra] → Accepted. It adds no change to the music.
- [Reference counts shrink, so version 3 and 4 rates have different denominators] → Report raw counts for both and rescore the same run.
- [Equal chords at an edge can match by chance] → List every crossing in the ten complete inputs and check it by hand.
