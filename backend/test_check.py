from check import appears, build_questions, verify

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


def test_small_punctuation_differences_still_match():
    p = verify([{"label": "confirmed", "text": "Wants a website", "quote": "modern website \u2014 ASAP!"}], SRC)[0]
    assert p["label"] == "confirmed" and p["verified"]


def test_words_not_in_the_text_do_not_appear():
    assert appears("asap", SRC)
    assert not appears("simple", SRC)
    assert not appears("...", SRC)


def test_every_gap_gets_a_question_sorted_by_priority():
    points = [
        {"label": "missing", "text": "Colours.", "question": "Any colours?", "priority": "low"},
        {"label": "confirmed", "text": "Wants a website", "question": "Ignored?", "priority": "high"},
        {"label": "unclear", "text": "Deadline.", "question": None, "priority": None},
        {"label": "missing", "text": "Budget", "question": "What budget?", "priority": "high"},
    ]
    assert build_questions(points) == [
        {"q": "What budget?", "priority": "high"},
        {"q": "Could you clarify this: Deadline?", "priority": "medium"},
        {"q": "Any colours?", "priority": "low"},
    ]
    assert all("question" not in p and "priority" not in p for p in points)
