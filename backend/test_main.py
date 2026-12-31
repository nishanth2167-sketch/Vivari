import httpx
from fastapi.testclient import TestClient

import main


def fake_post(monkeypatch, *replies):
    """Make httpx.post return the given (status, json) replies in order; return the models called."""
    queue, models = list(replies), []

    def post(url, json, **_):
        models.append(json["model"])
        status, data = queue.pop(0)
        return httpx.Response(status, json=data)

    monkeypatch.setattr(main.httpx, "post", post)
    monkeypatch.setattr(main.time, "sleep", lambda _: None)
    return models


def test_retries_once_then_uses_backup_model(monkeypatch):
    models = fake_post(monkeypatch, (429, {}), (503, {}), (200, {}))
    assert main.call_groq({}, "k").status_code == 200
    assert models == [main.MODEL, main.MODEL, main.FALLBACK]


def test_other_errors_are_not_retried(monkeypatch):
    models = fake_post(monkeypatch, (401, {}))
    assert main.call_groq({}, "k").status_code == 401
    assert models == [main.MODEL]


def reply(content):
    return 200, {"choices": [{"message": {"content": content}}]}


def test_malformed_reply_is_asked_again_once(monkeypatch):
    good = '{"points": [{"label": "Missing", "text": "Budget"}]}'
    models = fake_post(monkeypatch, reply("not json"), reply(good))
    out = main.ask_brief({}, "k")
    assert out["points"][0]["label"] == "missing" and out["deliverables"] == []
    assert len(models) == 2


def test_same_text_is_answered_from_cache(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "k")
    main.CACHE.clear()
    models = fake_post(monkeypatch, reply('{"points": []}'))
    client = TestClient(main.app)
    first = client.post("/analyze", json={"text": "I need a website"})
    second = client.post("/analyze", json={"text": "i need  a WEBSITE "})
    assert first.status_code == second.status_code == 200 and first.json() == second.json()
    assert len(models) == 1


def test_eleventh_request_in_a_minute_is_refused(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "k")
    main.limiter.reset()
    main.CACHE.clear()
    fake_post(monkeypatch, reply('{"points": []}'))
    client = TestClient(main.app)
    codes = [client.post("/analyze", json={"text": "I need a website"}).status_code for _ in range(11)]
    assert codes == [200] * 10 + [429]
