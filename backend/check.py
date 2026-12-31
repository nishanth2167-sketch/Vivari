import unicodedata

ORDER = {"high": 0, "medium": 1, "low": 2}


def norm(s: str) -> str:
    """Lowercase, ignore punctuation and extra spaces. % & # @ change the meaning, so they stay."""
    s = s.lower().replace("'", "").replace("\u2019", "").replace("\u2018", "")
    s = "".join(" " if unicodedata.category(c).startswith("P") and c not in "%&#@" else c for c in s)
    return " ".join(s.split())


def appears(part: str, source: str) -> bool:
    part = norm(part)
    return bool(part) and part in norm(source)


def verify(points: list[dict], source: str) -> list[dict]:
    """A point only keeps its quote if the quote really appears in the client's text.
    A 'confirmed' point without a real quote is downgraded to 'unclear'."""
    for p in points:
        q = p.get("quote")
        p["verified"] = bool(q) and appears(q, source)
        if not p["verified"]:
            p["quote"] = None
            if p.get("label") == "confirmed":
                p["label"] = "unclear"
                p["downgraded"] = True
    return points


def build_questions(points: list[dict]) -> list[dict]:
    """One question for every unclear or missing point, most urgent first."""
    questions = []
    for p in points:
        q, priority = p.pop("question", None), p.pop("priority", None) or "medium"
        if p["label"] != "confirmed":
            # shortcut: the backup question is English only, translate if other languages matter
            q = q or f"Could you clarify this: {p['text'].rstrip('.?')}?"
            questions.append({"q": q, "priority": priority})
    return sorted(questions, key=lambda x: ORDER[x["priority"]])
