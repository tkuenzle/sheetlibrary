# Design

## Context

The photo test set (#191) holds each song's sheet, frozen from the library. This session runs in a container that is cleared after a while, so nothing kept only here survives. The repository is public. The models need a GPU, which this session doesn't have.

## Goals / Non-Goals

**Goals:**
- Runs that can be repeated: the same mp3, lyrics and models give the same sheet.
- A choice of models #94 can start from, with the time and cost per song.

**Non-Goals:**
- Code that survives. Every script in this spike is thrown away.
- Comparing many models of each kind. One or two per step is enough to see if the approach works.

## Decisions

**The lyrics come from the sheet.** The lyrics, section labels and line breaks of the song's sheet are the given lyrics, with the chords stripped. So the owner types nothing, and the result has the same words and lines as the sheet. Only the chords can differ.

**Alignment is checked on its own first.** Each aligner finds when each letter of the lyrics is sung, on the split-off vocals. The owner listens to a few lines per song with the word times shown, and the better aligner is used for the rest. If neither is close, the spike stops there and says so. Chords placed on a wrong time can't be judged.
- *MMS*: built for many languages, including ones it has no data for, with the letters romanized first.
- *German wav2vec2*: Swiss German spelling is close to how it sounds in German.

**Chords go on the letter sung when they start.** A chord starts at a time. It goes on the first letter of the syllable sung at that time, or after the line if no word is sung then. As a first try, chords where no lyrics are sung, such as an intro, become lines of chords only in the nearest section. Whether they should be their own sections is open (see proposal.md). The chord times are snapped to beats first, so a chord doesn't land a few milliseconds early on the syllable before.

**Two ways to finish.** The placed chords are turned into the photo answer format, so they can be read by the same reader as photo import.
- *Plain code*: the chords as the models give them, after snapping to beats.
- *Claude*: the plain result plus the chord times, asking Claude to tidy it up: drop short passing chords, spell chords in the key, and make repeated choruses agree. Claude doesn't move a chord to another syllable unless the times allow it.

**Second round: chords per beat.** The owner found the first round's chords cluttered: many chords where there should be none, and some wrong ones. The chord model's best guess every 0.09 s, snapped to beats, keeps every flicker of a beat or two. The second round:
- uses ChordMini's BTC checkpoint (DAFx 2026, MIT): the same model, trained on more audio, slightly better on every measure;
- averages the chord probabilities over each beat and picks the chord sequence with a penalty for each change, so a chord changes only on a beat, and lasts at least about two beats unless the evidence is strong. Only major, minor and seventh chords are kept, and chords in the song's key are favoured, not required;
- writes each part without singing once, with at most one chord per bar;
- gives Claude the top chords per beat with their probabilities, the key and the bar lines, so it can pick a likely second choice instead of only dropping chords.
Research found that smoothing barely changes the usual frame-based scores, since a short wrong chord costs little time. On a sheet each one is a whole extra chord, so the owner judges by eye and ear.

**Third round: hear the chords better.** The owner found the second round a lot better, but chords are still wrong now and then. A chord on the wrong syllable matters less, because it is easy to fix. With the sheet's own chord timing given, ChordMini still gets only about as many chords right as the second round does. The right chord is among its top three about nine times out of ten. So the third round improves what the model hears, not how chords are picked:
- runs ChordMini also on the instrumental and on the track without vocals and drums, and averages the three, since singing misleads chord models;
- takes the bass note from a bass track and favours chords built on it, since the most common mistake is a chord a fifth off;
- averages the probabilities over each repeat of a part, syllable by syllable, since the lyrics tell which parts repeat;
- lets Claude choose only among the top chords around each place, without moving chords, since moving them cost more than it gained on some songs.

**Runs on a rented GPU.** The models run as scripts on a serverless GPU, one song per call. Modal is the default, because it bills by the second and runs Python scripts as they are. The owner creates the account. The time and cost of each call are noted.

**Review as chords above the lyrics.** Each result is shown next to the song's sheet, transposed to the recording's key, both as chords above the lyrics. The owner marks each wrong chord and each chord on the wrong syllable.

**What is kept where.**
- mp3s, lyrics and results: only in the session's scratchpad. The results are sent to the owner as files.
- The repository: `docs/audio-import-spike.md`, with the models, their time and cost, and findings described in words, without quoting lyrics.
- The scripts: `spikes/audio-import/`, as the owner asked at the end, so #94 can start from them. They read the songs from a dataset checkout and name none.

## Risks / Trade-offs

- [The recording differs from the sheet: another key, a verse left out, an instrumental part] → Transpose the sheet to the recording's key. The owner says per song what else differs, and the lyrics follow the recording.
- [Swiss German singing is aligned badly] → Checked first, on its own, so the spike can stop early.
- [Splitting off the vocals leaves the band in, or cuts words] → The aligner gets the split vocals. If a song aligns badly, try it again on the full mix to tell the two apart.
