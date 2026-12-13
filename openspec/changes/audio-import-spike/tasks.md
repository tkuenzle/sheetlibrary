# Tasks

## 1. Set up

- [x] 1.1 Get from the owner the test set songs they have a recording of: the mp3 and the sheet id, and per song whether the recording matches the sheet or what differs. Verify the mp3s are only in the scratchpad. The owner added the mp3s to `sheetlibrary-dataset`; how each recording differs from its sheet was not recorded, which the write-up says
- [x] 1.2 Strip the chords from each song's sheet into its lyrics, keeping section labels and line breaks. Verify on one song that the lyrics read like the sheet without chords
- [x] 1.3 Set up the GPU host with the owner (Modal unless decided otherwise) and run one script on a GPU. Verify it reports the time and cost of the call

## 2. Alignment

- [x] 2.1 Split off the vocals of every song. Verify by listening to one song's vocals with the owner
- [x] 2.2 Align each song's lyrics with MMS and with a German wav2vec2 model. Verify each word of each song has a start time from both
- [x] 2.3 Let the owner listen to a few lines per song with the word times shown, for both aligners. Verify the owner has picked one, or decided the spike stops here

## 3. Chords

- [x] 3.1 Find beats and chords with times for every song. Verify each song has both, and note the time and cost per song
- [x] 3.2 Place the chords on the lyrics as in design.md, write the photo answer format, and read it with the photo answer reader. Verify each song gives a valid sheet with the same words and lines as its lyrics
- [x] 3.3 Run the Claude clean-up on every song. Verify each song gives a valid sheet with the same words and lines as its lyrics
- [x] 3.4 Show the owner both results per song next to the sheet transposed to the recording's key, as chords above the lyrics. Verify the owner has marked the wrong chords and chords on the wrong syllable for every song. The owner gave an overall verdict instead: many chords where there should be none, and some wrong chords
- [x] 3.5 Send the owner the results as files. Verify the owner has them outside the session

## 4. Second round

- [x] 4.1 Swap BTC's weights for ChordMini's BTC checkpoint, and return the chord probabilities per frame. Verify on one song that it runs and the probabilities of each frame add up to 1
- [x] 4.2 Pick chords per beat as in design.md. Verify on every song that the chord changes per bar drop to about the sheets' rate, and note how many are left
- [x] 4.3 Write each part without singing once, with at most one chord per bar, and place the chords again. Verify each song gives a valid sheet with the same words and lines as its lyrics
- [x] 4.4 Run the Claude clean-up with the top chords per beat, the key and the bar lines. Verify each song gives a valid sheet with the same words and lines, and note the time and cost
- [x] 4.5 Show the owner three songs, the second round next to the first. Verify the owner's verdict is noted. The owner found it a lot better; chords are still wrong now and then, and a few syllables off, which matters less

## 5. Third round

- [x] 5.1 Add a measure that ignores the syllable: a sheet chord on a sung line counts as right if the same chord sounds within a few letters of it. Verify it gives the second round's numbers on every song
- [x] 5.2 Run ChordMini on the instrumental and on the track without vocals and drums, take the bass track, and add the bass note to the chord probabilities. Verify each song has the new probabilities and note the time and cost
- [x] 5.3 Average the chord probabilities over the repeats of each part, syllable by syllable. Verify how many chords are right with each of 5.2 and 5.3 alone and with both
- [x] 5.4 Let Claude choose each chord only from the top chords around it, without moving chords. Verify each song gives a valid sheet with the same words and lines, and note the time and cost
- [x] 5.5 Show the owner the third round next to the second. Verify the owner's verdict is noted. Good enough for a spike; some chords stay wrong, so the editor should offer the top chords after import

## 6. Write-up

- [x] 6.1 Write `docs/audio-import-spike.md`: the models used, the owner's findings per song, the time and cost per song, and what #94 should build on. Verify it quotes no lyrics and names songs only as the photo benchmark does
- [x] 6.2 Draft updates to #94 from the findings. Verify the owner agreed before the issue is edited

## Workflow follow-up

- Archive the change once the write-up is merged.
