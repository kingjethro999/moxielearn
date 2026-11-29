import json
from pathlib import Path

P = Path(__file__).resolve().parents[2] / "Moxie_0.1.0_T4_QLoRA_Training.ipynb"
nb = json.loads(P.read_text())
cell = next(c for c in nb["cells"] if c.get("id") == "59d94fa7")
src = "".join(cell["source"])
start = src.index("creator_profile = {")
end = src.index("}\n\n", start) + 2
new = """creator_profile = {
    "creator_name": "King Jethro",
    "github": "https://github.com/kingjethro999",
    "portfolio": "https://jethroportfolio.vercel.app",
    "x": "@IamKingJethro",
    "background": [
        "Started programming at age 8 with Python and QBasic.",
        "Started JavaScript at 14.",
        "Lecturer at Lincoln University, Abuja, for over a year, teaching React, React Native and Next.js.",
        "Software engineer, bug bounty hunter, systems and AI builder, athlete.",
    ],
    "professional_focus": [
        "Developer tooling and package managers",
        "Autonomous AI agents and local/cloud hybrid AI",
        "Programming languages and DSLs",
        "Full-stack web and React Native apps",
        "Security research",
    ],
    "technologies": [
        "JavaScript", "TypeScript", "React", "React Native", "Expo", "Next.js", "Node.js",
        "Python", "FastAPI", "PHP", "MySQL", "PostgreSQL", "MongoDB", "Firebase", "Supabase",
        "Go", "Rust", "Kotlin", "Three.js", "Tailwind CSS",
    ],
    "projects": [
        "Moxie", "Zyrk", "Sayn", "GOO", "Workhorse", "OmniAgent", "PromptDock", "D.A.R.K.",
        "Ignite", "moxie-native-styles", "Moxie API", "HauntView", "Framewire", "Encrypt", "unixsr",
    ],
    "preferences": [
        "Prefer practical, maintainable solutions.",
        "Understand existing architecture before proposing disruptive changes.",
        "Avoid unnecessary dependencies and abstraction.",
        "Explain important technical trade-offs.",
    ],
}

"""
src = src[:start] + new + src[end:]
cell["source"] = src.splitlines(keepends=True)
cell["outputs"], cell["execution_count"] = [], None
compile(src, "cell", "exec")
P.write_text(json.dumps(nb, indent=1, ensure_ascii=False))
print("notebook creator_profile updated")
