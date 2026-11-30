# Tasks

## 1. The test set repo

- [x] 1.1 Owner: create the private repo `sheetlibrary-dataset` and give the agent access. Verify the agent can clone it
- [x] 1.2 First commit: `.gitattributes` with LFS rules for `*.heic`, `*.jpg`, `*.jpeg` and `*.png`, a README (what the set is for, that it stays private, the layout from design.md, how to add a song with the script) and an empty `songs/`. Verify `git check-attr filter -- songs/x/photos/01.heic` reports `lfs`, then push

## 2. The script

- [x] 2.1 Add `scripts/**/*.test.ts` to `apps/web/vitest.config.ts`. Verify `just test` still passes
- [x] 2.2 Write the parts that don't need wrangler in `apps/web/scripts/`: the sheet id check, the slug, finding a song by its id, the LFS check and writing the folder with a swap. Verify their tests pass on a temporary git repo with a made-up sheet, including an invalid id, a photo without an LFS rule and a re-run after a title change
- [x] 2.3 Write the script around them: read the sheet with wrangler (`--remote`, or `--local` with the flag), check it with the envelope check, require photos on each run, print the title and revision it froze. Add `photo-test-set` to `apps/web/package.json` and a usage comment at the top. Verify with `--local` on a sheet from `just dev`, into a clone of the test set: the folder appears with `expected.json` and numbered photos, and `git lfs status` lists the photos
- [x] 2.4 Verify `just check` passes
- [x] 2.5 Add `--batch <folder>`: a folder per sheet id, photos in page order by name, hidden files skipped, failures reported while the other songs are added. Update the usage comment and the test set's README. Verify with tests for the order (`page2` before `page10`), a folder that isn't a sheet id and an empty folder, and with `--local` on two songs into a clone of the test set
- [x] 2.6 Flag hidden characters in the title, artist, section labels and lyrics, still adding the song, and drop them from the slug. A batch repeats the warnings in its summary. Update the test set's README. Verify with tests for a soft hyphen in the title and a zero-width space in a line, and with `--local` on a sheet with a soft hyphen
- [x] 2.7 Also flag letters from another script inside a word in Latin letters, such as a Cyrillic е in "Wäärеd", but not words fully in another script. Update the test set's README. Verify with tests for a Cyrillic е in a word and a line fully in Cyrillic, and with `--local` on a sheet with a Cyrillic е

## 3. The 11 songs

- [ ] 3.1 Owner: run the script on the Mac for each of the 11 songs in production, with their photos in page order. Verify the test set has 11 folders, each `expected.json` names the right song, `git lfs ls-files` lists every photo, and the commit is pushed

## Workflow follow-up

- Archive the change once the PR is merged and the 11 songs are pushed.
