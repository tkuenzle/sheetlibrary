# Proposal

## Why

The benchmark (#102) needs real photos, each with the sheet it should give. The 11 songs imported in production have both: the photos on the owner's phone, and a sheet the owner corrected to match the songbook. Today they aren't collected anywhere, and the pages are under copyright, so they can't go in this repo.

## What Changes

- A private GitHub repo, `sheetlibrary-dataset`, holds one folder per song: the photos as taken, in page order, and the expected sheet, frozen from production. The owner creates the repo; the change sets it up with Git LFS for photos from the first commit, a README and the folder layout.
- A script in this repo adds a song to a checkout of the test set from a sheet id and its photos, or every song in a folder that holds one folder of photos per sheet id. It reads the sheet from the production database with one fixed query that only reads, run on the owner's Mac with their Cloudflare login.
- The expected sheet is frozen: later edits in the library don't change it. Running the script again for a song replaces it on purpose.
- The owner adds 10 of the 11 songs from production. The prod sheets are the only source; the spike's corrected answers are not used.
- This repo holds only the script. No photos, lyrics or sheets.

"Expected sheet" is used instead of "key", which already means a song's musical key here.

## Capabilities

### New Capabilities

- `photo-test-set`: the private set of real photos and expected sheets for measuring photo import, and the script that adds songs to it.

### Modified Capabilities

None.

## Impact

- `apps/web/scripts/`: the new script, and a `photo-test-set` entry in `apps/web/package.json`.
- `apps/web/vitest.config.ts`: also runs tests next to the scripts.
- A new private repo, `sheetlibrary-dataset`, outside this one.
- Production D1 is only read.

## Open Questions

- On a re-run without photos, should the song keep its photos, or must photos always be given?
- When a song's photos are replaced, what happens to its prepared versions (#110), which no longer match?
- `docs/photo-import-spike.md` says the songs for #102 are with the owner. Should it point to the test set now?
