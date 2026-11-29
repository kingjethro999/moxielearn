import json, re
from pathlib import Path

d = json.loads((Path(__file__).parent / "github.json").read_text())
lines = [json.dumps(d["profile"], ensure_ascii=False)]
for r in d["repos"]:
    rd = re.sub(
        r"<[^>]+>|!\[[^\]]*\]\([^)]*\)|\[!\[.*?\)\]\(.*?\)", "", r["readme_excerpt"]
    )
    rd = re.sub(r"\s+", " ", rd).strip()[:450]
    lines.append(
        f"## {r['name']} | {r['language']} | {','.join(r['languages'])} | *{r['stars']} | {r['created_at'][:10]} | {r['homepage'] or ''}\n desc: {r['description']}\n topics: {r['topics']}\n readme: {rd}"
    )
(Path(__file__).parent / "summary.txt").write_text("\n".join(lines), encoding="utf-8")
