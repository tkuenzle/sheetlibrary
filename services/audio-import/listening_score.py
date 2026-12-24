"""Build private listening requests and rescore saved replies locally."""

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path


def request_for(data, pairs):
    missing = data["result"]["attempts"]["missing"]
    supplied = missing["current"]["lines"]
    ref = data["ref"]
    keep = []
    sung = 0
    for i, line in enumerate(
        line for section in ref["sheet"]["sections"] for line in section["lines"]
    ):
        if line["text"].strip():
            sung += 1
            if i not in ref["omit"]:
                keep.append(sung)
    by_number = dict(zip(keep, supplied, strict=True))
    clips, requests = [], []
    for pair in pairs:
        source = by_number[pair["source"]]["text"]
        a, b = pair["times"]
        for interval in (a, b):
            if interval not in clips:
                clips.append(interval)
        requests.append([clips.index(a), clips.index(b), source])
    cues = missing["warped"]["cues"]
    return {
        "clips": clips,
        "pairs": requests,
        "lyrics": "\n".join(
            ("\n" if "label" in l else "") + l["text"] for l in supplied
        ).strip(),
        "starts": [round(cues[str(i)][0], 1) for i in range(len(cues))],
    }


def words(text):
    return re.findall(r"[^\W\d_]+", text.lower())


def edits(want, got, substitution=1):
    row = list(range(len(got) + 1))
    for i, a in enumerate(want):
        nxt = [i + 1]
        for j, b in enumerate(got):
            nxt.append(
                min(
                    row[j] + (0 if a == b else substitution),
                    row[j + 1] + 1,
                    nxt[-1] + 1,
                )
            )
        row = nxt
    return row[-1]


def compare(counts, want, supplied, first, second):
    """Detection compares the two hypotheses. Wording scores the second alone."""
    changed = want != supplied
    counts["pairs"] += 1
    counts["changed"] += changed
    counts["words"] += len(want)
    errors = edits(want, second)
    counts["errors"] += errors
    delta = edits(want, supplied) - errors
    counts["fewerErrors"] += max(delta, 0)
    counts["moreErrors"] += max(-delta, 0)
    counts["empty"] += not second
    if changed:
        counts["flagged"] += first != second
        counts["correct"] += second == want
        counts["copied"] += second == supplied
        counts["changedWords"] += len(want)
        counts["changedErrors"] += errors
        if want[1:] == supplied[1:]:
            counts["firstWord"] += second[:1] == want[:1]
    else:
        counts["false"] += first != second
        counts["wrong"] += second != want


def agreed_edges(supplied, readings):
    """Only replace an edge if two models also got the source edge right."""
    result = supplied.copy()
    if not supplied:
        return result
    for edge in (0, -1) if len(supplied) > 1 else (0,):
        votes = Counter(
            second[edge]
            for first, second in readings
            if first and second and first[edge] == supplied[edge]
        )
        if votes:
            word, count = votes.most_common(1)[0]
            if count >= 2:
                result[edge] = word
    return result


def score_pairs(summary, pairs, expected, saved):
    requests = saved["request"]["pairs"]
    for i, (pair, (a, b, text)) in enumerate(zip(pairs, requests, strict=True)):
        supplied = words(text)
        want = words(expected[pair["repeat"] - 1])
        if (want != supplied) != pair["changed"]:
            raise ValueError("Missing or inconsistent listening correction")
        compare(summary["copy"], want, supplied, supplied, supplied)
        for track in ("mix", "vocals"):
            readings = []
            for model in ("voxtral", "whisper", "qwen"):
                solo = saved[model][track]["solo"]
                first, second = words(solo[a]), words(solo[b])
                readings.append((first, second))
                compare(summary[f"{model}-{track}"], want, supplied, first, second)
            compare(
                summary[f"edges-{track}"],
                want,
                supplied,
                supplied,
                agreed_edges(supplied, readings),
            )
            for mode in ("blind", "guided"):
                reply = words(saved["voxtral"][track][mode][i])
                second = supplied if reply == ["same"] else reply
                counts = summary[f"{mode}-{track}"]
                counts["sameReplies"] += reply == ["same"]
                compare(counts, want, supplied, supplied, second)


def timed_matches(want, cues, output, times, *, exclude=()):
    """Match identical lines in order whose starts agree within a second."""
    ignored = {tuple(words(line)) for line in exclude}
    actual = [words(line) for line in output]
    row = [0] * (len(output) + 1)
    for i, text in enumerate(want):
        target = words(text)
        if tuple(target) in ignored:
            continue
        start = cues[str(i)][0]
        nxt = [0]
        for j, line in enumerate(actual):
            agrees = target == line and abs(start - times[str(j)][0]) <= 1
            nxt.append(max(row[j + 1], nxt[-1], row[j] + agrees))
        row = nxt
    return row[-1]


def score_song(counts, want, supplied, transcript):
    output = [line for line in transcript.splitlines() if words(line)]
    actual = [words(l) for l in output]
    original = [words(l) for l in supplied]
    reference = [words(l) for l in want]

    def same(lines):
        # Insertion/deletion distance yields the longest common subsequence.
        return (len(lines) + len(actual) - edits(lines, actual, 2)) // 2

    matches = same(reference)
    retained = same(original)
    # Count changed lines even if they appeared in the wrong place.
    variants = [line for line in reference if line not in original]
    counts["variants"] += len(variants)
    counts["variantsPresent"] += sum(
        (Counter(map(tuple, variants)) & Counter(map(tuple, actual))).values()
    )
    counts["reference"] += len(reference)
    counts["supplied"] += len(original)
    counts["songs"] += 1
    counts["complete"] += actual == reference
    counts["preserved"] += retained == len(original)
    counts["lostSupplied"] += len(original) - retained
    counts["missing"] += len(reference) - matches
    counts["extra"] += len(actual) - matches
    expected_words = words(" ".join(want))
    counts["words"] += len(expected_words)
    counts["errors"] += edits(expected_words, words(transcript))


def report(folder):
    from recording import lyrics

    summary = defaultdict(Counter)
    songs = defaultdict(Counter)
    seconds = Counter()
    overrides = json.loads((folder / "scoring" / "corrections.json").read_text())
    for path in sorted((folder / "differences-local").glob("*.json")):
        data = json.loads((folder / path.name).read_text())
        pairs = json.loads(path.read_text())["pairs"]
        saved = json.loads((folder / "transcripts" / path.name).read_text())
        if saved["request"] != request_for(data, pairs):
            raise ValueError("Mismatched listening input")
        attempts = data["result"]["attempts"]
        want = [l["text"] for l in attempts["complete"]["current"]["lines"]]
        for i, text in overrides.get(path.stem, {}).items():
            want[int(i) - 1] = text
        score_pairs(summary, pairs, want, saved)
        supplied = [l["text"] for l in attempts["missing"]["current"]["lines"]]
        cues = attempts["complete"]["current"]["cues"]
        for method in ("current", "warped"):
            trial = attempts["missing"][method]
            lines = [l["text"] for l in trial["lines"]]
            score_song(songs[method], want, supplied, "\n".join(lines))
            songs[method]["timed"] += timed_matches(want, cues, lines, trial["cues"])
        for track in ("mix", "vocals"):
            trial = saved["voxtral"][track]
            score_song(songs[track], want, supplied, trial["song"])
            aligned = trial["alignment"]
            songs[track]["aligned"] += aligned is not None
            if aligned is not None:
                lines = [l["text"] for l in lyrics(trial["song"])]
                songs[track]["timed"] += timed_matches(
                    want, cues, lines, aligned["cues"]
                )
                songs[track]["variantsTimed"] += timed_matches(
                    want, cues, lines, aligned["cues"], exclude=supplied
                )
        seconds["total"] += saved["seconds"]
        for name in ("voxtral", "whisper", "qwen"):
            seconds[name] += saved[name]["seconds"]
    if not summary:
        raise ValueError("No comparison inputs")
    return {"pairs": summary, "songs": songs, "seconds": seconds}


if __name__ == "__main__":
    print(json.dumps(report(Path(sys.argv[1]))))
