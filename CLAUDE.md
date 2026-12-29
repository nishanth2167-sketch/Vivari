# Vivari

Website: paste a vague client request, get a draft brief (Confirmed / Unclear / Missing points, each with the client's own quote, a deliverables checklist, prioritised client questions). Editable and copyable. No logins, no integrations.

- `backend/` FastAPI. `POST /analyze` calls Groq, then `check.py` verifies every quote really appears in the client's text and downgrades Confirmed points that fail.
- `frontend/` React + TypeScript + Vite. One page.
- Run backend: `cd backend && uvicorn main:app --reload`. Run frontend: `cd frontend && npm run dev`. Tests: `cd backend && pytest`.

Rules
- Never commit `.env` or any API key. The repo is public.
- Keep it simple: one page, one endpoint. Round 3 improvements are separate work, do not add them early.
- A feature counts only if it works on the deployed link. Update the README "Done / Not done yet" lists when something changes.
