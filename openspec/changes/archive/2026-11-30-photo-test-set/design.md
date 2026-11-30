# Design

## Context

Sheets live in D1's `sheet` table: id, revision, title, artist and `content`, the chord sheet as JSON with its format and version. Scripts in `apps/web/scripts/` run with `node` and are type-checked by `tsconfig.node.json`, but Vitest only runs tests under `app/`.

## Decisions

### Layout of the test set

```
sheetlibrary-dataset/
  .gitattributes          photos (*.heic, *.jpg, *.jpeg, *.png) through LFS
  README.md
  songs/<slug>/
    expected.json         the sheet envelope: id, revision, title, artist, content
    photos/01.heic …      as taken, extension in lowercase
    prep-<name>/…         later, from #110
```

`expected.json` is the sheet envelope as stored, so #102 can check it and compare it with the chord sheet model as is. It also carries the sheet id and revision, so there is no second metadata file. When it was frozen is in the git history.

The folder is named after the title (`Drüü Könige` → `druu-konige`). A re-run finds the song by the id in `expected.json`, not by the name, so a changed title doesn't create a second folder. If a new song's slug is taken, the script adds the start of the sheet id.

### Reading production

The script runs `wrangler d1 execute sheetlibrary --remote --json --command "select id, revision, title, artist, content from sheet where id = '<id>'"`. `--command` takes the query as text, so the id is checked against the sheet id rule (12 characters of `A–Z a–z 0–9 - _`) before it goes into the query. That rule leaves nothing that could end the string. The result is checked with the chord sheet model's envelope check before anything is written.

A `--local` flag reads the local dev database instead. It lets the script be tried end to end without production.

Alternative: the D1 HTTP API with bound parameters. It needs an API token the owner doesn't have set up; the wrangler login is already there.

### Many songs at once

`--batch <folder>` takes the place of the sheet id and photos. Each song is read and added as on its own, one query per song. The photos are sorted with `localeCompare` and `numeric`, so `page2` comes before `page10`. A failed song doesn't stop the others; the script lists what failed at the end and exits with an error. Running it again is safe, since songs that were added are replaced with the same sheet and photos.

### Hidden characters

Unicode format characters (`\p{Cf}`: soft hyphens, zero-width spaces and joiners, direction marks, byte order marks) are flagged, since they can't be seen in the library but make a word differ from what a model reads off the page. The script warns and still adds the song: the expected sheet stays a copy of what is stored, and the fix belongs in the library. A batch repeats the warnings in its summary.

Letters from another script that look like Latin ones, such as a Cyrillic е, do the same harm. They are flagged only inside a word that also has Latin letters, so a song written in another script gets no warnings.

### Changing nothing on an error

The script checks everything first: the id, the sheet, that each photo exists, and that `git check-attr filter` reports `lfs` for each photo's path in the test set. Only then does it write. It writes the new folder next to the old one and swaps them, so a failure halfway leaves the song as it was. It doesn't commit; the owner reviews and commits.

### Tests

The parts that don't need wrangler (id check, slug, finding a song, the LFS check, writing the folder) get tests next to the script, on a temporary git repo with a made-up sheet. `vitest.config.ts` also includes `scripts/**/*.test.ts`.

## Risks / Trade-offs

- [A photo committed outside LFS is hard to remove from the history] → `.gitattributes` is in the first commit, and the script refuses a photo LFS wouldn't take.
- [The wrangler login can write to production] → The script builds a single fixed `select`; there is no way to pass it other SQL.
