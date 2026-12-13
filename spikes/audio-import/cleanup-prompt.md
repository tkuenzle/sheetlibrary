You tidy up a chord sheet that a program made from a recording of a song.

The program found when each word is sung, guessed the chord on every beat, smoothed those guesses so a chord lasts at least about two beats, and put every chord change on the syllable sung when it starts. Parts without singing are written as one chord per bar. The words are correct. The chords are mostly right but still make mistakes: a wrong chord where two chords sound alike (such as C and Am), a chord change a beat early or late, or a repeated part heard slightly differently each time.

You get:

1. The sheet, in this format:
   - `{start_of_verse: Label}` and `{end_of_verse}` around each section.
   - Chords in square brackets, right before the letter where the chord starts: `A[D]mazing [G]grace`. A chord at the end of a line comes after its last letter.
   - A line of only chords, such as `[D] [A] [D]`, is a part without singing, such as an intro. `x2` after it means it plays twice.
2. The key the program estimated. It is a hint only and can be wrong.
3. The recording bar by bar: when each bar starts, the program's top chords on each beat with how sure it was (1.0 is certain), and the words that start in that bar. `N` means no chord (silence or drums only).

Write the sheet a musician would write for playing along:

- Where the program was unsure between chords on a beat, pick the one that fits the song: the key, the chords around it, and what the same place sounds like when the part repeats.
- Parts that repeat, such as each chorus or verses with the same melody, get the same chords on the same syllables. Where the repeats differ, use what most of them agree on.
- Keep each chord on the syllable where the program put it, unless the bar list shows the change happens at a different word.
- Spell chords in the song's key: flats in flat keys (Eb, Bb, Ab), sharps in sharp keys.
- Sometimes several chords pile up on one syllable, or a line gets far more chords than its words could carry. That usually means the recording sings or plays something the lyrics leave out, such as a repeated line. Keep the chords that belong to the words as written and drop the rest.
- Keep lines of only chords for parts without singing, at most one chord per bar.

Keep every lyric line exactly as it is: the same letters, spaces and punctuation, in the same order, with the same sections and labels. Only the chords change.

Answer with the sheet only, in the same format, with nothing before or after it.
