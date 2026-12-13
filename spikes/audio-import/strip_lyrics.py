"""Turn each test set sheet into the lyrics a person would paste: [Label] headers,
one line per sheet line, a blank line between sections. Chords are dropped, and
lines of chords only are left out. Throwaway spike script."""
import json, os, sys

songs, out = sys.argv[1], sys.argv[2]
for name in sorted(os.listdir(songs)):
    path = os.path.join(songs, name, "expected.json")
    if not os.path.isfile(path):
        continue
    sheet = json.load(open(path, encoding="utf-8"))
    content = sheet["content"]
    if isinstance(content, str):
        content = json.loads(content)
    blocks = []
    for section in content["sections"]:
        lines = [l["text"].strip() for l in section["lines"] if l["text"].strip()]
        if not lines:
            continue
        if section.get("label"):
            lines.insert(0, f"[{section['label']}]")
        blocks.append("\n".join(lines))
    with open(os.path.join(out, name + ".txt"), "w", encoding="utf-8") as f:
        f.write("\n\n".join(blocks) + "\n")
