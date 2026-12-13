"""Spike 5.4: Claude picks each sung chord from the program's choices; it cannot move or add chords.
usage: cleanup-choices.py <work dir> [slug ...]
Reads answer3-mms.txt, placement3-mms.json, chords3.json; writes answer3-mms-claude{VARIANT}.txt and cleanup3-mms{VARIANT}.json."""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

S = sys.argv[1]
ONLY = sys.argv[2:]
VARIANT = os.environ.get("VARIANT", "b")
PROMPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cleanup-choices-prompt.md")
SHARP2FLAT = {"A#": "Bb", "D#": "Eb", "G#": "Ab", "C#": "Db", "F#": "Gb"}
FLAT_MAJOR = {"F", "A#", "D#", "G#", "C#"}
FLAT_MINOR = {"D", "G", "C", "F", "A#", "D#"}
CH = re.compile(r"\[([^\]]+)\]")


def spell(name, key):
    if name == "N":
        return name
    flat = key["tonic"] in (FLAT_MINOR if key["minor"] else FLAT_MAJOR)
    root = name[:2] if len(name) > 1 and name[1] == "#" else name[:1]
    return (SHARP2FLAT.get(root, root) if flat else root) + name[len(root):]


def prepare(slug):
    d = f"{S}/results/{slug}"
    text = open(f"{d}/answer3-mms.txt", encoding="utf-8").read().rstrip("\n").split("\n")
    placement = json.load(open(f"{d}/placement3-mms.json"))
    c3 = json.load(open(f"{d}/chords3.json"))
    key, pb = c3["key"], c3["per_beat"]
    times = [p["t"] for p in placement]
    by_line = {}
    for i, p in enumerate(placement):
        if p["where"]:
            end = times[i + 1] if i + 1 < len(times) else p["t"] + 2
            by_line.setdefault(p["where"][0], []).append((p["where"][1], p["chord"], p["t"], end))
    for li in by_line:
        by_line[li].sort(key=lambda x: x[0])  # same order as in the text
    numbered, items, li = [], [], 0
    for line in text:
        plain = CH.sub("", line)
        if line.startswith("{") or not plain.strip() or re.fullmatch(r"\s*x\d+\s*", plain):
            numbered.append(line); continue
        ours = by_line.get(li, [])
        found = CH.findall(line)
        assert len(found) == len(ours) and all(f == o[1] for f, o in zip(found, ours)), (slug, li, found, ours)
        k = iter(range(len(ours)))
        def num(m):
            j = next(k); n = len(items) + 1
            _, name, t0, t1 = ours[j]
            agg = {}
            beats = [b for b in pb if t0 - 0.05 <= b["t"] < t1 - 0.05] or [min(pb, key=lambda b: abs(b["t"] - t0))]
            for b in beats:
                for c, p in b["top"]:
                    c = spell(c, key)
                    agg[c] = agg.get(c, 0) + p / len(beats)
            agg.pop("N", None)
            agg[name] = max(agg.get(name, 0), 0.01)
            choices = sorted(agg.items(), key=lambda x: -x[1])[:4]
            choices = [(c, p) for c, p in choices if p >= 0.05 or c == name]
            pos = ours[j][0]
            items.append({"n": n, "chord": name, "t0": t0, "t1": t1, "choices": choices, "line": len(numbered), "j": j,
                          "li": li, "word": plain[:pos].count(" "), "nwords": len(plain.split())})
            return f"[{n}:{m.group(1)}]"
        numbered.append(CH.sub(num, line))
        li += 1
    # The same place in the other repeats of the part: same line of the part, same word.
    groups = line_groups(slug)
    for it in items:
        g = groups[it["li"]]
        it["same"] = [o["n"] for o in items if o is not it and o["li"] != it["li"] and g[0] is not None
                      and groups[o["li"]] == g and o["nwords"] == it["nwords"] and abs(o["word"] - it["word"]) <= 0]
    return text, numbered, items, key


def line_groups(slug):
    out, label, k = [], None, 0
    for raw in open(f"{S}/lyrics/{slug}.txt", encoding="utf-8").read().split("\n"):
        m = re.match(r"^\[(.*)\]$", raw.strip())
        if m:
            label, k = re.sub(r"[\s\d.]+$", "", m.group(1)).lower(), 0
        elif raw.strip():
            out.append((label, k)); k += 1
    return out


def message(numbered, items, key):
    keyname = spell(key["tonic"], key) + (" minor" if key["minor"] else " major")
    rows = [f"{it['n']:3}  {it['t0']:6.1f}s {it['t1'] - it['t0']:4.1f}s  best: {it['chord']:5}  choices: "
            + ", ".join(f"{c} {p:.2f}" for c, p in it["choices"])
            + (f"   same place in other repeats: " + ", ".join(f"{m}" for m in it["same"]) if it["same"] else "") for it in items]
    return ("## 1. Sheet\n\n" + "\n".join(numbered) + f"\n\n## 2. Estimated key\n\n{keyname}\n\n## 3. Choices\n\n"
            + "\n".join(rows) + "\n")


def apply(text, items, answer):
    pick = {}
    for row in answer.strip().split("\n"):
        m = re.match(r"^\s*(\d+)\s+(\S+)\s*$", row)
        if m:
            pick[int(m.group(1))] = m.group(2)
    out = list(text)
    changed = invalid = 0
    by_line = {}
    for it in items:
        c = pick.get(it["n"], it["chord"])
        if c not in [x for x, _ in it["choices"]]:
            invalid += 1; c = it["chord"]
        changed += c != it["chord"]
        by_line.setdefault(it["line"], []).append(c)
    for ln, cs in by_line.items():
        it = iter(cs)
        prev = [None]
        def sub(m):
            c = next(it)
            if c == prev[0]:
                return ""   # the same chord again on this line: drop it
            prev[0] = c
            return f"[{c}]"
        out[ln] = CH.sub(sub, out[ln])
    return out, changed, invalid, len(pick)


def run(slug):
    text, numbered, items, key = prepare(slug)
    msg = message(numbered, items, key)
    if os.environ.get("DRY"):
        return slug, {"msg": msg}
    t = time.time()
    p = subprocess.run(
        ["claude", "-p", "--model", "opus", "--effort", "medium", "--system-prompt-file", PROMPT,
         "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence",
         "--output-format", "json"],
        input=msg, capture_output=True, text=True, cwd=S, timeout=900)
    wall = time.time() - t
    if p.returncode != 0:
        return slug, {"error": p.stderr[-2000:] or p.stdout[-2000:]}
    r = json.loads(p.stdout)
    out, changed, invalid, answered = apply(text, items, r["result"])
    d = f"{S}/results/{slug}"
    open(f"{d}/answer3-mms-claude{VARIANT}.txt", "w", encoding="utf-8").write("\n".join(out) + "\n")
    info = {"wall_s": wall, "cost_usd": r.get("total_cost_usd"), "usage": r.get("usage"), "chords": len(items),
            "answered": answered, "changed": changed, "invalid": invalid, "input_chars": len(msg), "raw": r["result"]}
    json.dump(info, open(f"{d}/cleanup3-mms{VARIANT}.json", "w"), indent=1)
    return slug, info


if __name__ == "__main__":
    slugs = [s for s in sorted(os.listdir(f"{S}/results"))
             if os.path.isfile(f"{S}/results/{s}/answer3-mms.txt") and (not ONLY or s in ONLY)]
    with ThreadPoolExecutor(5) as ex:
        for slug, info in ex.map(run, slugs):
            if "msg" in info:
                print(info["msg"][:3000]); break
            if "error" in info:
                print(f"{slug:38} ERROR {info['error'][:300]}")
            else:
                print(f"{slug:38} {info['wall_s']:6.1f}s  ${info['cost_usd'] or 0:.3f}  chords {info['chords']} answered "
                      f"{info['answered']} changed {info['changed']} invalid {info['invalid']}")
