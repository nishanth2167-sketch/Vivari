"""Send every file in samples/ to a running backend and print the briefs.
Usage: python try_samples.py [server URL, default http://127.0.0.1:8000]"""

import pathlib
import sys

import httpx

sys.stdout.reconfigure(encoding="utf-8")  # the Windows console default cannot print every character
url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"

for path in sorted(pathlib.Path(__file__).with_name("samples").glob("*.txt")):
    text = path.read_text(encoding="utf-8").strip()
    print(f"\n=== {path.name} ===\n{text}")
    r = httpx.post(f"{url}/analyze", json={"text": text}, timeout=200)
    if r.status_code != 200:
        print("FAILED", r.status_code, r.text)
        continue
    out = r.json()
    for p in out["points"]:
        quote = f'  <- "{p["quote"]}"' if p["quote"] else ""
        moved = "  (moved: quote not found)" if p.get("downgraded") else ""
        print(f"  [{p['label']}] {p['text']}{quote}{moved}")
    print("  Deliverables:", "; ".join(out["deliverables"]))
    for q in out["questions"]:
        print(f"  ({q['priority']}) {q['q']}")
    print("  Vague words:", ", ".join(out["vague_words"]))
