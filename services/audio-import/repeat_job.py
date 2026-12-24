"""Private benchmark only. Split, listen and recognize once per recording."""

import json
import sys
import traceback
from pathlib import Path
from time import monotonic
from types import SimpleNamespace

from recording import lyrics, words


def timed(lines, align):
    tokens = words(lines)
    align(tokens)
    return tokens


def compare(path, inputs, listen, methods):
    start = monotonic()
    evidence, align = listen(path)
    seconds = monotonic() - start
    attempts = {}
    for variant, text in inputs.items():
        lines = lyrics(text)
        start = monotonic()
        baseline = timed(lines, align)
        elapsed = monotonic() - start
        results = {
            "current": {
                "lines": lines,
                "added": [],
                "words": baseline,
                "seconds": elapsed,
            }
        }
        for name, recognize in methods.items():
            start = monotonic()
            expanded, added = recognize(evidence, lines, baseline)
            tokens = timed(expanded, align) if added else baseline
            results[name] = {
                "lines": expanded,
                "added": added,
                "words": tokens,
                "seconds": elapsed + monotonic() - start,
            }
        attempts[variant] = results
    return {"listen": seconds, "attempts": attempts, "transcript": evidence.transcript}


def hear(path):
    from align import listen, time_words
    from recognition import transcribe, vocal_features

    model, scores, frame = listen(path)
    cpu = scores.cpu().numpy()
    evidence = SimpleNamespace(
        scores=cpu,
        frame=frame,
        encode=model.tokenizer.text_to_ids,
        transcript=transcribe(cpu, list(model.decoder.vocabulary)),
        features=vocal_features(path, frame),
    )
    return evidence, lambda tokens: time_words(path, tokens, model, scores, frame)


def prepare(directory, audio, inputs):
    from pipeline import run_step

    (directory / "song.mp3").write_bytes(audio)
    (directory / "inputs.json").write_text(json.dumps(inputs))
    start = monotonic()
    run_step("vocals", directory)
    return monotonic() - start


if __name__ == "__main__":
    from passages import grouped, warped
    from recognition import free, guided, vocal_matches

    directory = Path(sys.argv[1])
    inputs = json.loads((directory / "inputs.json").read_text())
    methods = {
        "guided": guided,
        "vocals": vocal_matches,
        "free": free,
        "grouped": grouped,
        "warped": warped,
    }
    try:
        result = compare(str(directory / "vocals.wav"), inputs, hear, methods)
        (directory / "attempts.json").write_text(json.dumps(result))
    except (
        RuntimeError,
        ValueError,
        TypeError,
        AttributeError,
        IndexError,
        KeyError,
    ) as error:
        frames = traceback.extract_tb(error.__traceback__)
        trace = [f"{Path(f.filename).name}:{f.lineno}" for f in frames]
        (directory / "attempts.json").write_text(
            json.dumps({"error": type(error).__name__, "trace": trace})
        )
