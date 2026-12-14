"""Spike 4.4: Claude tidies the round 2 answer, given the top chords per beat, the key and bar lines.
usage: cleanup.py <work dir> [slug ...]
Writes results/<slug>/answer{R}-mms-claudefree.txt and cleanup{R}-mms-free.json (time, cost, tokens)."""
import json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

S = sys.argv[1]
ONLY = sys.argv[2:]
R = os.environ.get("ROUND", "3")
PROMPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cleanup-prompt.md")
FLAT_MAJOR = {"F", "A#", "D#", "G#", "C#"}
FLAT_MINOR = {"D", "G", "C", "F", "A#", "D#"}
SHARP2FLAT = {"A#": "Bb", "D#": "Eb", "G#": "Ab", "C#": "Db", "F#": "Gb"}


def spell(name, key):
    if name == "N":
        return name
    flat = key["tonic"] in (FLAT_MINOR if key["minor"] else FLAT_MAJOR)
    root = name[:2] if len(name) > 1 and name[1] == "#" else name[:1]
    return (SHARP2FLAT.get(root, root) if flat else root) + name[len(root):]


def user_message(slug):
    d = f"{S}/results/{slug}"
    sheet = open(f"{d}/answer{R}-mms.txt", encoding="utf-8").read()
    c2 = json.load(open(f"{d}/chords{R}.json"))
    key = c2["key"]
    al = json.load(open(f"{d}/align.json", encoding="utf-8"))
    words = sorted(al["mms"], key=lambda w: w["t0"])
    beats = c2["per_beat"]
    bars, cur = [], []
    for b in beats:
        if b["down"] and cur:
            bars.append(cur); cur = []
        cur.append(b)
    if cur:
        bars.append(cur)
    out = []
    for i, bar in enumerate(bars):
        t0 = bar[0]["t"]
        t1 = bars[i + 1][0]["t"] if i + 1 < len(bars) else t0 + 4
        cells = []
        for b in bar:
            top = [(n, p) for n, p in b["top"] if p >= 0.1] or b["top"][:1]
            cells.append(" ".join(f"{spell(n, key)} {p:.2f}".replace(" 0.", " .") for n, p in top))
        ws = [f"{w['text']}(line {w['line'] + 1})" for w in words if t0 <= w["t0"] < t1]
        out.append(f"bar {i + 1:3} {t0:6.1f}s | " + " | ".join(cells) + " |" + ("  words: " + " ".join(ws) if ws else ""))
    keyname = spell(key["tonic"], key) + (" minor" if key["minor"] else " major")
    return (f"## 1. Sheet\n\n{sheet}\n## 2. Estimated key\n\n{keyname}\n\n## 3. Bar by bar\n\n" + "\n".join(out) + "\n")


def run(slug):
    msg = user_message(slug)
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
    d = f"{S}/results/{slug}"
    open(f"{d}/answer{R}-mms-claudefree.txt", "w", encoding="utf-8").write(r["result"].strip() + "\n")
    info = {"wall_s": wall, "cost_usd": r.get("total_cost_usd"), "usage": r.get("usage"),
            "model": list((r.get("modelUsage") or {}).keys()), "input_chars": len(msg)}
    json.dump(info, open(f"{d}/cleanup{R}-mms-free.json", "w"), indent=1)
    return slug, info


if __name__ == "__main__":
    slugs = [s for s in sorted(os.listdir(f"{S}/results"))
             if os.path.isfile(f"{S}/results/{s}/answer{R}-mms.txt") and (not ONLY or s in ONLY)]
    if os.environ.get("DRY"):
        print(user_message(slugs[0])); sys.exit()
    with ThreadPoolExecutor(5) as ex:
        for slug, info in ex.map(run, slugs):
            if "error" in info:
                print(f"{slug:38} ERROR {info['error'][:300]}")
            else:
                u = info["usage"] or {}
                print(f"{slug:38} {info['wall_s']:6.1f}s  ${info['cost_usd'] or 0:.3f}  in {u.get('input_tokens')} "
                      f"out {u.get('output_tokens')}  chars {info['input_chars']}")
