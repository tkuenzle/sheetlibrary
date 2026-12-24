"""Choose known pairs locally. Only intervals are sent to the detector."""

import json
import math
import sys
from difflib import SequenceMatcher
from pathlib import Path

METHODS = ("duration", "vocals", "nemo", "xlsr", "vocalsPeak", "nemoPeak", "xlsrPeak")


def pairs(data, changed):
    ref = data["ref"]
    current = data["result"]["attempts"]["complete"]["current"]
    lines = [line["text"] for line in current["lines"]]
    indices = [
        i
        for i, line in enumerate(
            line for s in ref["sheet"]["sections"] for line in s["lines"]
        )
        if line["text"].strip()
    ]
    if len(indices) != len(lines):
        raise ValueError("Incomplete cue list")
    keep = [i for i, n in enumerate(indices) if n not in ref["omit"]]
    result = []
    for i, text in enumerate(lines):
        if i in keep:
            continue
        # The closest supplied spelling identifies the comparison example.
        # Ties go to the earliest supplied occurrence. Never compare to self.
        j = max(keep, key=lambda k: SequenceMatcher(None, text, lines[k]).ratio())
        result.append(
            {
                "source": j + 1,
                "repeat": i + 1,
                "changed": text != lines[j]
                or f"{ref['id']}:{i + 1}" in changed.split(","),
                "times": [current["cues"][str(k)] for k in (j, i)],
            }
        )
    return result


def evaluate(rows, method, quantile):
    """Calibrate on other songs' unchanged pairs, then pool held-out calls."""
    summary = {}
    for song in sorted({r["song"] for r in rows}):
        controls = sorted(
            r[method]
            for r in rows
            if r["song"] != song and not r["changed"] and r[method] is not None
        )
        if not controls:
            raise ValueError("Need unchanged pairs from other songs")
        cutoff = controls[math.ceil(quantile * len(controls)) - 1]
        test = [r for r in rows if r["song"] == song]
        flagged = [r for r in test if r[method] is not None and r[method] > cutoff]
        summary[song] = {
            "caught": sum(r["changed"] for r in flagged),
            "false": sum(not r["changed"] for r in flagged),
            "noScore": sum(r[method] is None for r in test),
        }
    return {
        "songs": summary,
        **{
            key: sum(s[key] for s in summary.values())
            for key in ("caught", "false", "noScore")
        },
    }


def false_for_all(rows, method):
    """Best case on this set if one cutoff must catch every changed line."""
    changes = [r[method] for r in rows if r["changed"]]
    if not changes or None in changes:
        return None
    lowest = min(changes)
    return sum(
        not r["changed"] and r[method] is not None and r[method] >= lowest for r in rows
    )


def report(folder):
    rows = []
    seconds = 0
    for path in sorted(folder.glob("*.json")):
        ref = json.loads(path.read_text())["ref"]
        if not ref["omit"]:
            continue
        result = json.loads((folder / "differences-local" / path.name).read_text())
        seconds += result["seconds"]
        for pair, scores in zip(result["pairs"], result["scores"], strict=True):
            rows.append({"song": ref["id"], "changed": pair["changed"], **scores})
    if not rows:
        raise ValueError("No pairs")
    return {
        "pairs": len(rows),
        "changed": sum(r["changed"] for r in rows),
        "seconds": seconds,
        "methods": {
            m: {
                "p95": evaluate(rows, m, 0.95),
                "max": evaluate(rows, m, 1),
                "falseForAll": false_for_all(rows, m),
            }
            for m in METHODS
        },
    }


if __name__ == "__main__":
    print(json.dumps(report(Path(sys.argv[1]))))
