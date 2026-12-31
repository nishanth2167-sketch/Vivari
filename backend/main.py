import hashlib
import os
import time
from collections import OrderedDict
from typing import Literal

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from check import ORDER, appears, build_questions, verify

load_dotenv()
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
FALLBACK = os.getenv("GROQ_FALLBACK_MODEL", "openai/gpt-oss-20b")
URL = "https://api.groq.com/openai/v1/chat/completions"

# shortcut: lives in this process only, emptied on restart; use a shared store if there is ever more than one server
CACHE: OrderedDict[str, dict] = OrderedDict()
CACHE_SIZE = 200

app = FastAPI(title="Vivari")
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
def too_many(request: Request, exc: RateLimitExceeded):
    # "detail" is the field the website shows to the user
    return JSONResponse({"detail": "Too many requests. Wait a minute and try again."}, status_code=429)


# shortcut: any origin allowed, lock to the Vercel URL via ORIGINS before Round 3
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

PROMPT = """You turn a vague client project request into a draft brief. Use ONLY what the client wrote.
Return JSON with exactly these keys:
- "points": list of {"label": "confirmed"|"unclear"|"missing", "text": short plain sentence, "quote": exact words copied from the request, or null, "question": string or null, "priority": "high"|"medium"|"low" or null}
- "deliverables": list of short strings
- "vague_words": list of vague words copied from the request (e.g. modern, simple, ASAP, nice, clean)

Points:
- Split the request into small points, ONE idea each. One sentence often holds several.
- confirmed = a fact the client clearly stated ("needs a website", "it is for a shop", a number, a named feature). Extract every such fact, even from a sentence that also has vague words: quote only the clear part. question and priority are null.
- unclear = vague, relative, undecided or a matter of taste (modern, simple, nice, clean, ASAP, tight budget, next month, maybe, you handle it, like <another app>, lots of, quickly). One point per vague word or idea, so "modern" and "simple" are two points.
- missing = important but never mentioned, quote null. You MUST output a separate missing point for EVERY item on this list that the client did not mention: (1) budget, (2) deadline date, (3) number of pages or screens, (4) content (text and photos), (5) examples or style they like, (6) who maintains it afterwards. Then add 1 or 2 gaps specific to this project.
- If the client mentioned a topic even vaguely (ASAP is a deadline), it is only "unclear": ask for the exact value there and do not also list it as missing.
- Every confirmed and unclear point has a quote copied character for character from the request.
- Every unclear and missing point has exactly one "question" and a "priority". No two questions about the same thing. Budget, deadline and main features are high.
- When the client asks for a feature (booking, ordering, registration) or compares to another app, ask how it should work or which parts they want.
- If the request ends with "Additional details from the client", those lines are the client's words too: a topic answered clearly there is confirmed and no longer unclear or missing. If the client says they do not know or leaves it to you, keep it unclear. A later answer also settles the vague word about the same topic: once a date is given, drop the "ASAP" point completely; once an amount is given, drop "tight budget".

Never add a date, year, price, platform, brand or other fact the client did not write, not even in a question.

Deliverables: first the things the client asked for, in their words. Then 2 to 4 things typical for this kind of project, each ending in " (to confirm)". Never present a suggestion as agreed.

Example. Request: "We are a gym and want a nice app, members should book classes."
{"points": [
{"label": "confirmed", "text": "Needs an app", "quote": "app", "question": null, "priority": null},
{"label": "confirmed", "text": "It is for a gym", "quote": "We are a gym", "question": null, "priority": null},
{"label": "unclear", "text": "Class booking", "quote": "members should book classes", "question": "How should booking a class work?", "priority": "high"},
{"label": "unclear", "text": "Nice look", "quote": "nice", "question": "What does a nice app look like to you?", "priority": "medium"},
{"label": "missing", "text": "Budget", "quote": null, "question": "What is your budget?", "priority": "high"}],
"deliverables": ["App with class booking", "Member login (to confirm)", "Class timetable screen (to confirm)"],
"vague_words": ["nice"]}
The example shows only ONE missing point to save space; your answer must have all that apply. It is about a different client: never copy its content.

Keep the language of the request. Return JSON only."""


class Req(BaseModel):
    text: str = Field(min_length=5, max_length=4000)


def lower(v):
    return v.lower() if isinstance(v, str) else v


class Point(BaseModel):
    label: Literal["confirmed", "unclear", "missing"]
    text: str
    quote: str | None = None
    question: str | None = None
    priority: str | None = None
    _lower = field_validator("label", mode="before")(lower)

    @field_validator("priority", mode="before")
    def known_priority(cls, v):
        return str(v).lower() if str(v).lower() in ORDER else None


class Brief(BaseModel):
    points: list[Point]
    deliverables: list[str] = []
    vague_words: list[str] = []


@app.get("/health")
def health():
    return {"ok": True}


def call_groq(body: dict, key: str) -> httpx.Response:
    """Main model, one retry after 1 second, then the backup model once. Only 429 and 5xx are retried."""
    for model, wait in ((MODEL, 0), (MODEL, 1), (FALLBACK, 0)):
        time.sleep(wait)
        r = httpx.post(URL, json={**body, "model": model}, headers={"Authorization": f"Bearer {key}"}, timeout=40)
        if r.status_code != 200:
            print("GROQ ERROR", r.status_code, r.text.replace(key, "***"), flush=True)
        if r.status_code != 429 and r.status_code < 500:
            break
    return r


def ask_brief(body: dict, key: str) -> dict:
    """Ask for a brief; if the reply does not have the right shape, ask one more time."""
    for _ in range(2):
        try:
            r = call_groq(body, key)
        except httpx.HTTPError:
            raise HTTPException(502, "Could not reach the AI service. Try again.")
        if r.status_code == 429:
            raise HTTPException(429, "The AI service is busy. Wait a few seconds and try again.")
        # Groq answers 400 json_validate_failed when the model itself wrote broken JSON
        if r.status_code == 400 and "json_validate_failed" in r.text:
            continue
        if r.status_code != 200:
            raise HTTPException(502, "The AI service returned an error.")
        try:
            content = r.json()["choices"][0]["message"]["content"]
            return Brief.model_validate_json(content).model_dump()
        except (KeyError, IndexError, ValueError, TypeError) as e:
            print("BAD AI REPLY", type(e).__name__, flush=True)
    raise HTTPException(502, "The AI answer was not readable. Try again.")


@app.post("/analyze")
@limiter.limit("10/minute")
def analyze(request: Request, req: Req):
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise HTTPException(500, "GROQ_API_KEY is not set on the server")
    # same words with different case or spacing count as the same request
    cache_key = hashlib.sha256(" ".join(req.text.split()).lower().encode()).hexdigest()
    if cache_key in CACHE:
        return CACHE[cache_key]
    body = {
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": PROMPT},
            {"role": "user", "content": req.text},
        ],
    }
    out = ask_brief(body, key)
    out["points"] = verify(out["points"], req.text)
    out["questions"] = build_questions(out["points"])
    out["vague_words"] = [w for w in out["vague_words"] if appears(w, req.text)]
    CACHE[cache_key] = out
    if len(CACHE) > CACHE_SIZE:
        CACHE.popitem(last=False)
    return out
