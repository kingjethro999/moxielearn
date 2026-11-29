#!/usr/bin/env python3
"""Collect public GitHub info about the creator with the gh CLI.

Writes data/creator/github.json (profile + public repos with description,
languages, topics, stars, and the first part of each README). Only PUBLIC,
non-fork repos are read. Review the file before using it for training.
"""

import base64
import json
import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parent / "data" / "creator"
OUT.mkdir(parents=True, exist_ok=True)


def gh(*args):
    r = subprocess.run(["gh", "api", *args], capture_output=True, text=True)
    if r.returncode != 0:
        return None
    return json.loads(r.stdout)


user = gh("user")
login = user["login"]
profile = {
    k: user.get(k)
    for k in (
        "login",
        "name",
        "bio",
        "company",
        "blog",
        "location",
        "twitter_username",
        "public_repos",
        "followers",
        "created_at",
        "html_url",
    )
}

repos = (
    gh(f"users/{login}/repos?per_page=100&type=owner&sort=updated", "--paginate") or []
)
out_repos = []
for r in repos:
    if r.get("fork") or r.get("private"):
        continue
    name = r["name"]
    langs = gh(f"repos/{login}/{name}/languages") or {}
    readme_obj = gh(f"repos/{login}/{name}/readme")
    readme = ""
    if readme_obj and readme_obj.get("content"):
        try:
            readme = base64.b64decode(readme_obj["content"]).decode("utf-8", "replace")[
                :3000
            ]
        except Exception:
            pass
    out_repos.append(
        {
            "name": name,
            "description": r.get("description"),
            "url": r.get("html_url"),
            "homepage": r.get("homepage"),
            "language": r.get("language"),
            "languages": list(langs.keys())[:6],
            "topics": r.get("topics", []),
            "stars": r.get("stargazers_count", 0),
            "created_at": r.get("created_at"),
            "updated_at": r.get("pushed_at"),
            "readme_excerpt": readme,
        }
    )
    print(f"  {name}: {r.get('language')} * {r.get('stargazers_count', 0)}")

data = {"profile": profile, "repos": out_repos}
(OUT / "github.json").write_text(
    json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8"
)
print(
    f"profile: {profile['name']} ({login}), {len(out_repos)} public non-fork repos -> {OUT / 'github.json'}"
)
