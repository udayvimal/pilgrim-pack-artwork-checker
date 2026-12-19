# Build, test and verify

Run the smallest command that proves the change, then widen.

## Setup (once)

Needs Python 3.11+, Node 18+ and Tesseract on `PATH` (`tesseract --version`).

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed --reset          # demo users, products, A01 to A12 with history

cd ../frontend
npm install
```

## By type of change

| Changed | Run |
|---|---|
| Frontend only | `cd frontend && npx tsc -b && npm run lint`, then `npm run build` |
| Workflow, audit, API | `cd backend && python -m pytest -q tests/test_workflow.py` |
| OCR, engine, `rules.yaml` | `python -m pytest -q tests/test_checker.py`, then `python scripts/generate_check_results.py` and `git diff output/check_results.csv` |
| Anything before handing over | `ruff check app scripts tests`, `python -m pytest -q` (expect 35 passed), `npm run lint` and `npm run build` |
| README evidence | `pip install -r requirements-dev.txt && python -m playwright install chromium`, then `python scripts/make_charts.py` and `python scripts/screenshots.py http://localhost:8000 <API_URL>` |

`test_checker.py` runs OCR on all 13 artworks and takes about a minute.

## Run locally

```bash
cd backend && uvicorn app.main:app --port 8000 --reload   # API + built frontend, docs at /docs
cd frontend && npm run dev                                # hot reload at http://localhost:5173
```

## Docker (app + Postgres)

```bash
docker compose up --build    # http://localhost:8000, seeds only an empty database
```

## Gotchas

- The app reads environment variables only. It does not load `.env`. Leave `DATABASE_URL` unset for SQLite.
- `.env.example` sets `DATABASE_URL` to Postgres. Do not copy it for a local SQLite run.
- `python -m app.seed --reset` wipes the local database, including anything uploaded by hand.
- On Windows, write files from Python with `encoding="utf-8"`. The default code page breaks on characters like `·` and `→`.
- uvicorn without `--reload` keeps serving old code after backend edits. Restart it.
