import re

_QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s.translate(_QUOTES)).strip().lower()


def verify(points: list[dict], source: str) -> list[dict]:
    """A point only keeps its quote if the quote really appears in the client's text.
    A 'confirmed' point without a real quote is downgraded to 'unclear'."""
    src = norm(source)
    for p in points:
        q = p.get("quote")
        p["verified"] = bool(q) and norm(q) in src
        if not p["verified"]:
            p["quote"] = None
            if p.get("label") == "confirmed":
                p["label"] = "unclear"
                p["downgraded"] = True
    return points
