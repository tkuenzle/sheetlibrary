"""Find sung passages using the vocals and one supplied text only."""

from itertools import pairwise

import numpy as np
from recognition import Match, examples, fixed_matches
from recording import words


def subsequence(similarity):
    """Best score and start for each possible end on the vocal track.

    Each row is a template frame. The first may start anywhere. Compare
    one frame to one, two to one or one to two. Charge for changing speed
    and keep the total weight equal to the number of template frames.
    """
    width = similarity.shape[1]
    starts = np.arange(width + 1)
    prev = np.zeros(width + 1, dtype=similarity.dtype)
    older, earlier = prev, starts
    for i, row in enumerate(similarity):
        cost = np.full_like(prev, -np.inf)
        origin = np.zeros_like(starts)
        cost[1:] = prev[:-1] + row
        origin[1:] = starts[:-1]
        slow = prev[:-2] + (row[:-1] + row[1:]) / 2 - 0.12
        origin[2:] = np.where(slow > cost[2:], starts[:-2], origin[2:])
        np.maximum(cost[2:], slow, out=cost[2:])
        if i:
            fast = older[:-1] + similarity[i - 1] + row - 0.12
            origin[1:] = np.where(fast > cost[1:], earlier[:-1], origin[1:])
            np.maximum(cost[1:], fast, out=cost[1:])
        older, earlier = prev, starts
        prev, starts = cost, origin
    return prev, starts


def warped_matches(evidence, samples, minimum):
    features = evidence.features
    for i, start, stop, active in samples:
        size = stop - start
        scores, starts = subsequence(features[start:stop] @ features.T)
        scores /= active
        ends = np.arange(len(scores))
        duration = ends - starts
        scores[(duration < size * 0.7) | (duration > size * 1.4)] = 0
        while scores.max() > minimum:
            b = int(scores.argmax())
            a = int(starts[b])
            yield Match(a, b, i, float(scores[b]))
            scores[(ends > a) & (starts < b)] = 0


def chains(matches, frame, lines):
    """Find the best run of consecutive lines ending at each match.

    Starting a passage costs 0.18. A neighbor can support a weaker line,
    but a single line is never enough. Allow a little overlap at the cut.
    """
    paths = []
    for m in sorted(matches, key=lambda x: x.end):
        best = (-0.18, ())
        for value, path in paths:
            prev = path[-1]
            if m.line != prev.line + 1 or "label" in lines[m.line]:
                continue
            gap = (m.start - prev.end) * frame
            if -0.25 <= gap <= 2.5 and value > best[0]:
                best = value, path
        value, path = best
        value += m.score - 0.43
        path = (*path, m)
        paths.append((value, path))
        if len(path) >= 2 and value > 0:
            yield value, path


def select(matches, frame, lines):
    """Weighted interval scheduling. Several passes may use one template."""
    best = [(0, 0, ())]
    for value, path in chains(matches, frame, lines):
        start = path[0].start
        _, score, taken = next(row for row in reversed(best) if row[0] <= start)
        if score + value > best[-1][1]:
            best.append((path[-1].end, score + value, (*taken, path)))
    return best[-1][2]


def templates(samples, typical, cuts, baseline, active, frame):
    """Estimate a stretched section ending from the spacing of timed lines."""
    good = {i: (a, b, n) for i, a, b, n in samples if n <= 1.65 * typical}
    steps = [
        a - good[i - 1][0]
        for i, (a, _, _) in good.items()
        if i - 1 in good and i not in cuts
    ]
    if steps:
        step = int(np.median(steps))
        starts = {}
        for word in baseline:
            starts.setdefault(word["line"], round(word["t0"] / frame))
        for first, stop in pairwise(cuts):
            k = next((i for i in range(first, stop) if i not in good), stop)
            if k - first < 2 or k == stop or k not in starts:
                continue
            a = starts[k]
            if any(
                abs(delta - step) > 0.3 * step
                for delta in (a - good[k - 1][0], good[k - 1][0] - good[k - 2][0])
            ):
                continue
            tail = {}
            for i in range(k, stop):
                b = a + step
                if (
                    b > min(len(active) - 1, starts.get(stop, len(active) - 1))
                    or active[b] - active[a] < 0.5 * step
                ):
                    break
                tail[i] = (a, b, active[b] - active[a])
                a = b
            else:
                good.update(tail)
    return [(i, *good[i]) for i in sorted(good)]


def insertions(paths, active, typical, left, right, first, stop, cuts):
    """Divide remaining vocal time among the supplied lines in this gap."""
    count = stop - first
    lengths = [active[p[-1].end] - active[p[0].start] for p in paths]
    remaining = active[right] - active[left] - sum(lengths)
    if remaining + 0.3 * typical < 0.65 * count * typical:
        return
    used = active[left]
    for path, length in zip(paths, lengths, strict=True):
        before = active[path[0].start] - used
        index = first + round(count * before / max(1, remaining))
        # Within one line, prefer to leave the supplied section intact.
        cut = min(cuts, key=lambda n: abs(n - index))
        if abs(cut - index) <= 1:
            index = cut
        yield min(stop, max(first, index)), path
        used += length


def expand(evidence, lines, baseline, search):
    """Keep well timed lines in place. Find repeats in the remaining audio."""
    frame = evidence.frame
    active = np.r_[0, np.cumsum(np.linalg.norm(evidence.features, axis=1) > 0)]
    samples = list(examples(evidence, lines, baseline))
    if len(samples) < 2:
        return lines, []
    # Long alignments can include the missing passage. Use a short typical
    # line as the scale, counting only frames with vocal energy.
    typical = np.quantile([size for _, _, _, size in samples], 0.25)
    cuts = [i for i, line in enumerate(lines) if i == 0 or "label" in line] + [
        len(lines)
    ]
    sources = templates(samples, typical, cuts, baseline, active, frame)
    anchors = [(i, a, b) for i, a, b, _ in sources]
    spans = {i: (a, b) for i, a, b in anchors}
    candidates = [
        m
        for m in search(evidence, sources, 0.4)
        if m.end <= spans[m.line][0] or m.start >= spans[m.line][1]
    ]
    output, added = [], []
    left = cursor = 0
    margin = round(0.3 * typical)
    for i, right, stop in [*anchors, (len(lines), len(active) - 1, 0)]:
        space = active[right] - active[left]
        count = i - cursor
        if space > (count * 0.65 + 1.25) * typical:
            matches = [
                m
                for m in candidates
                if m.start >= left - margin and m.end <= right + margin
            ]
            paths = select(matches, frame, lines)
            for index, path in insertions(
                paths, active, typical, left, right, cursor, i, cuts
            ):
                output.extend(lines[cursor:index])
                cursor = index
                for m in path:
                    added.append(len(output))
                    output.append(lines[m.line].copy())
        output.extend(lines[cursor : i + 1])
        cursor = i + 1
        left = stop
    return output, added


def grouped(evidence, lines, baseline):
    return expand(evidence, lines, baseline, fixed_matches)


def warped(evidence, lines, baseline):
    return expand(evidence, lines, baseline, warped_matches)


def restore(lines, baseline, hear, align):
    """Add repeats the lyrics leave out, then time the longer text.

    Without section breaks the matches are too loose, so change nothing.
    Load the vocals only when they are needed.
    """
    if sum("label" in line for line in lines) < 2:
        return lines, baseline, []
    expanded, added = warped(hear(), lines, baseline)
    if not added:
        return lines, baseline, []
    tokens = words(expanded)
    align(tokens)
    return expanded, tokens, added
