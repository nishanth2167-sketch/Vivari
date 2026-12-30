import json
import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from check import verify

load_dotenv()
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
URL = "https://api.groq.com/openai/v1/chat/completions"

app = FastAPI(title="Vivari")
# shortcut: any origin allowed, lock to the Vercel URL via ORIGINS before Round 3
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

PROMPT = """You turn a vague client project request into a draft brief. Use ONLY what the client wrote.
Return JSON with exactly these keys:
- "points": list of {"label": "confirmed"|"unclear"|"missing", "text": short plain sentence, "quote": exact words copied from the request, or null}
  confirmed = clearly stated. unclear = stated but vague or undecided. missing = important but never mentioned (quote must be null).
  Every confirmed and unclear point MUST have a quote copied character for character from the request. Never invent facts.
- "deliverables": list of short strings, the checklist of things to produce, based only on the request.
- "questions": list of {"q": question to ask the client, "priority": "high"|"medium"|"low"}, most important first. One per unclear or missing point.
- "vague_words": list of vague words copied from the request (e.g. modern, simple, ASAP).
Keep the language of the request. Return JSON only."""


class Req(BaseModel):
    text: str = Field(min_length=5, max_length=4000)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/analyze")
def analyze(req: Req):
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise HTTPException(500, "GROQ_API_KEY is not set on the server")
    body = {
        "model": MODEL,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": PROMPT},
            {"role": "user", "content": req.text},
        ],
    }
    try:
        r = httpx.post(URL, json=body, headers={"Authorization": f"Bearer {key}"}, timeout=40)
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach the AI service. Try again.")
    if r.status_code != 200:
        print("GROQ ERROR", r.status_code, r.text.replace(key, "***"), flush=True)
    if r.status_code == 429:
        raise HTTPException(429, "The AI service is busy. Wait a few seconds and try again.")
    if r.status_code != 200:
        raise HTTPException(502, "The AI service returned an error.")
    try:
        out = json.loads(r.json()["choices"][0]["message"]["content"])
        out["points"] = verify(list(out.get("points", [])), req.text)
    except (KeyError, ValueError, TypeError):
        raise HTTPException(502, "The AI answer was not readable. Try again.")
    out.setdefault("deliverables", [])
    out.setdefault("questions", [])
    out.setdefault("vague_words", [])
    return out
