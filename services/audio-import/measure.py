"""Private diagnostics. The deployed import continues to call process directly."""

import json
from pathlib import Path
from time import monotonic

from pipeline import process, run_step


def measure(audio, text, run=run_step, clock=monotonic):
    from recording import details, lyrics, words

    start = clock()
    cues = {}
    added = []
    evidence = {}
    try:
        details(audio)
        lines = lyrics(text)

        def capture(step, directory):
            run(step, directory)
            if step == "lyrics":
                timed = json.loads((directory / "words.json").read_text())
                added.extend(json.loads((directory / "added.json").read_text()))
                for word in timed:
                    del word["text"]
                    if word["line"] in added:
                        continue
                    # Number cues by supplied line, as playback expects.
                    line = word["line"] - sum(n < word["line"] for n in added)
                    cue = cues.setdefault(line, [word["t0"], word["t1"]])
                    cue[1] = word["t1"]
                evidence["words"] = timed
            elif step == "beat":
                rhythm = json.loads((directory / "beats.json").read_text())
                evidence["downbeats"] = rhythm["downbeats"]
            elif step == "placing":
                evidence["beats"] = json.loads((directory / "choices.json").read_text())

        answer = process(audio, lines, words(lines), lambda _: None, capture)
        return dict(
            answer=answer, added=added, cues=cues, evidence=evidence, seconds=clock() - start
        )
    except Exception:
        # Never forward exceptions containing lyrics or tags.
        return dict(error="failed", seconds=clock() - start)


if __name__ == "__main__":
    # Run in the music environment. Reuse placement's text rules with every
    # letter present, independently of the model's timing predictions.
    import sys

    from place import syllables

    target = Path(sys.argv[1])
    lines, tokens = json.loads(target.read_text())
    for word in tokens:
        word.update(t1=0, chars={str(i): 0 for i, c in enumerate(word["text"]) if c.isalpha()})
    offsets = [[] for _ in lines]
    for _, line, at, _ in syllables(tokens):
        offsets[line].append(len(lines[line]["text"][:at].encode("utf-16-le")) // 2)
    target.write_text(json.dumps(offsets))
