from check import verify

SRC = "I need a modern website, ASAP. Maybe 5 pages?"


def test_real_quote_stays_confirmed():
    p = verify([{"label": "confirmed", "text": "Wants a website", "quote": "a modern website"}], SRC)[0]
    assert p["label"] == "confirmed" and p["verified"]


def test_invented_quote_is_downgraded():
    p = verify([{"label": "confirmed", "text": "Budget is 5k", "quote": "budget is $5000"}], SRC)[0]
    assert p["label"] == "unclear" and p["downgraded"] and p["quote"] is None


def test_missing_point_has_no_quote_and_stays_missing():
    p = verify([{"label": "missing", "text": "Deadline date", "quote": None}], SRC)[0]
    assert p["label"] == "missing"


def test_spacing_and_case_do_not_break_match():
    p = verify([{"label": "unclear", "text": "Page count", "quote": "MAYBE   5 pages"}], SRC)[0]
    assert p["verified"]
