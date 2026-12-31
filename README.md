# Vivari

Paste a vague client request. Get a draft brief: what is confirmed, what is unclear, what is missing, with the client's own words quoted, a deliverables checklist and the questions to ask.

## Run it

Backend (needs a free Groq API key from console.groq.com):

```
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # then put your key in .env
uvicorn main:app --reload
```

Frontend (second terminal):

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Tests: `cd backend && pytest`.

## Deploy

- Backend on Render: root `backend`, build `pip install -r requirements.txt`, start `uvicorn main:app --host 0.0.0.0 --port $PORT --forwarded-allow-ips '*'` (so the rate limit counts each visitor, not Render's proxy), env var `GROQ_API_KEY`.
- Frontend on Vercel: root `frontend`, env var `VITE_API_URL` = the Render URL.

## Status (update before submitting)

Done: paste request, AI sorts points, quote check, editable brief, copy, retry with backup model, reply shape check, cache, rate limit, a question for every gap, side chat to add missing details.
Not done yet: checklist and questions are shown only inside the brief text; no export file.
