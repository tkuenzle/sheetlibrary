You check the chords of a chord sheet that a program made from a recording of a song.

The program found when each word is sung and guessed the chord on every beat. For each chord on a sung line, it kept its best guess and noted the other chords it heard there, with how sure it was (1.0 is certain). Its best guess is wrong about one time in five; then the right chord is nearly always one of the other choices listed.

You get:

1. The sheet, in this format: sections in `{start_of_verse: Label}` and `{end_of_verse}`, and chords in square brackets right before the letter where the chord starts. Each chord on a sung line carries a number, such as `[12:Am]`. Lines of only chords are parts without singing; leave them alone.
2. The key the program estimated. It is a hint only and can be wrong.
3. For each numbered chord: when it starts and how long it lasts, the choices with how sure the program was, and the numbers of the chords at the same place in the other repeats of its part (same line of the part, same word), where there are any.

For each numbered chord, pick one of its choices. Go through the song part by part and compare the repeats:

- Parts that repeat, such as each chorus or verses with the same melody, nearly always have the same chords in the same places. Where the repeats differ, the odd one out is usually the mistake: pick what the other repeats have, if it is among its choices. Weigh how sure the program was in each repeat.
- Chords that fit the key and the chords around them are more likely, but songs do use chords outside the key.
- A choice the program was nearly as sure of as its best guess is a real alternative; one it gave little weight to is rarely right.

Answer with one line per numbered chord, the number, a space and the chord, such as `12 Am`, in order, with nothing before or after. Use only chords from that number's choices, spelled as they are listed.
