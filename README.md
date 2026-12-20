# Pack Artwork Checker: Catch Label Errors Before Print, Track Every Approval

<div align="center">

**Upload a pack artwork and see within seconds whether it is safe to print, what is wrong and where.**

*Every finding names the rule it breaks and is boxed on the artwork. Each version moves through five human approvals, and the history is hash-chained so nobody can quietly change an approval.*

## ▶ [Open the live demo → pack-artwork-checker.vercel.app](https://pack-artwork-checker.vercel.app)

[![Open the live demo](https://img.shields.io/badge/LIVE_DEMO-Open_the_app-4F46E5?style=for-the-badge)](https://pack-artwork-checker.vercel.app)
[![Demo video](https://img.shields.io/badge/DEMO_VIDEO-Watch_4_min-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/Hq3MscDx5qs)
[![API docs](https://img.shields.io/badge/API-Interactive_docs-16A34A?style=for-the-badge)](https://backend-production-3a977714.up.railway.app/docs)
[![Real API responses](https://img.shields.io/badge/API-Real_responses-0EA5E9?style=for-the-badge)](#live-api-real-responses)

**No password.** Pick any demo user: designer, design lead, brand manager, regulatory, quality or print vendor.

[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19_+_Vite-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Tesseract](https://img.shields.io/badge/OCR-Tesseract_5-5A5A5A?style=flat-square)](https://github.com/tesseract-ocr/tesseract)
[![Postgres](https://img.shields.io/badge/DB-Supabase_Postgres-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tests](https://img.shields.io/badge/pytest-35_passing-2ea44f?style=flat-square)](backend/tests)
[![No LLM](https://img.shields.io/badge/LLM_calls-none-71717A?style=flat-square)](CHOICES.md#1-checking-an-llm-reads-the-label--fixed-rules-plus-ocr)

### 🔗 Deliverable Links

| | Link |
|---|---|
| 🌐 **Live App** | **[pack-artwork-checker.vercel.app](https://pack-artwork-checker.vercel.app)** |
| 🎥 **Demo video** | **[youtu.be/Hq3MscDx5qs](https://youtu.be/Hq3MscDx5qs)** |
| 📘 **API docs (Swagger)** | [backend-production-3a977714.up.railway.app/docs](https://backend-production-3a977714.up.railway.app/docs) |
| 📄 **Required output** | [output/check_results.csv](output/check_results.csv) |
| 📐 **Architecture** | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 🧠 **Approach** | [APPROACH.md](APPROACH.md) |
| ⚖ **Key Choices** | [CHOICES.md](CHOICES.md) |
| 📝 **Build log** | [BUILD_LOG.md](BUILD_LOG.md) |

</div>

## Contents

**Start here**
1. [The Problem and What This App Does](#the-problem-and-what-this-app-does)
2. [Try It in 60 Seconds](#-try-it-in-60-seconds-live)
3. [Test the Full Review](#test-the-full-review-about-3-minutes)

**How it works and what it found**

4. [How It Works](#how-it-works)
5. [Results](#results)
6. [Screenshots](#screenshots)
7. [How Each Requirement Is Met](#how-each-requirement-is-met)
8. [Live API: Real Responses](#live-api-real-responses)

**For developers**

9. [Run It](#run-it-one-command)
10. [API Reference](#api-reference)
11. [Project Structure](#project-structure)
12. [Deployment](#deployment) · [Quality Gates](#quality-gates) · [Known Limitations](#known-limitations)

---

## The Problem and What This App Does

Before a pack goes to print, design, brand, regulatory, quality and the print vendor all check the artwork. Today that happens over WhatsApp and email.

| Problem today | How the app fixes it |
|---|---|
| Labels are checked by eye, and one missing detail (MRP, net quantity, manufacturer address) can stop a whole batch | Every upload is checked against the rule sheet in about 1.5 s. Each problem is boxed on the artwork and names its rule |
| Files get lost in chats, nobody knows which version is final or whose turn it is | One list of every artwork with its status, whose turn it is and for how long. Versions are kept in order, and only one can be ready to print |
| Nobody can prove who approved what | Five approvals in a fixed order, enforced on the server, and a hash-chained audit log that shows if anyone edits the past |

## ⏱ Try It in 60 Seconds (live)

1. Open **[the live app](https://pack-artwork-checker.vercel.app)** → click **Neha Iyer (Regulatory)**. Every artwork's problems are listed in plain words.
2. Open **A07** → the misspelt words are boxed on the artwork, each citing rule 2.2.
3. **Switch** (bottom left) → **Riya Sharma (Design lead)** → open **A03** → click **Reject** with no comment → refused. Add a comment → it goes back to design.
4. Open **Audit log** → **Chain verified**.

> The first request after a quiet spell can take a few seconds.

### Test the full review (about 3 minutes)

This is the flow from the brief: upload v1, reject it, upload v2, approve it through every step.

1. **Kabir Mehta (Designer)** → **Upload** → code `A20`, product **Detect from the artwork**, choose `backend/data/artworks/A02_Rosemary_Hair_Growth_Oil.png` → **Upload and check**. The wrong MRP is flagged (rule 1.3).
2. **Switch** → **Riya Sharma (Design lead)** → open **A20** → **Reject** with a comment. It goes back to design.
3. **Switch** → **Kabir Mehta** → open **A20** → **Upload new version** → choose `A02_v2_Rosemary_Hair_Growth_Oil.png`. It passes and restarts at step 1.
4. Approve it in order as **Riya Sharma**, **Arjun Nair**, **Neha Iyer**, **Vikram Singh** and **PrintWorks Ltd**. After step 5 it shows **Ready to print**.
5. Open **A20** to see both versions, who decided what and why, and how long each step took. Try approving as Kabir (the uploader) or out of turn: the server refuses.

---

## How It Works

```mermaid
flowchart LR
    A[Upload v1, v2 ...] --> B[OCR<br/>Tesseract, per panel]
    B --> C[Rule engine<br/>rules.yaml + product master]
    C --> D[Findings<br/>rule id, detail, box]
    D --> E[Review<br/>5 steps in order]
    E -->|reject + comment| A
    E -->|all five approve| F[Ready to print]
    E --> G[Audit log<br/>SHA-256 chain]
    E -.->|your turn| N[ntfy.sh push<br/>HTTP, retries]
```

1. **Read** the artwork per panel, zooming into tiny text ([CHOICES §4](CHOICES.md)).
2. **Check** every rule in `rules.md`, written as patterns and thresholds in [`rules.yaml`](backend/rules/rules.yaml). No LLM is involved ([why](CHOICES.md)).
3. **Review** in order: design lead, brand manager, regulatory, quality, print vendor. Enforced on the server.
4. **Notify** the next reviewer with a push through the [ntfy.sh](https://ntfy.sh) HTTP API. It is sent after the database commits, on a background thread, and retried on 429, 5xx or network errors. The result shows on the Notifications page.
5. **Prove** it: every event is chained to the one before, and `/api/audit/verify` recomputes the chain.

---

## Results

`cd backend && python scripts/generate_check_results.py` on the 12 numbered artworks → [`output/check_results.csv`](output/check_results.csv).

<p align="center"><img src="docs/charts/problems_by_artwork.png" alt="Problems found per artwork, by rule section" width="760"></p>

| Metric | Value |
|---|---|
| Problems reported on A01 to A12 | **17 across 9 artworks** |
| False alarms on the correct artworks (A01, A02_v2, A08, A12) | **0** |
| Findings that cite a rule from `rules.md` | **100%** |
| Check time per artwork | about 1.5 s (Tesseract, CPU only) |

| Artwork | What the checker reports | Rule |
|---|---|---|
| A01, A08, A12 | No problems | |
| A02 | MRP printed as Rs 499, master says Rs 449 (A02_v2 fixes it and passes) | 1.3 |
| A03 | No net quantity on either panel | 1.2 |
| A04 | "Cures hair fall", "100% guaranteed results" | 3.2, 3.3 |
| A05 | Ascorbyl Glucoside missing from the ingredient list | 1.11 |
| A06 | No batch number, no expiry | 1.5, 1.7 |
| A07 | "Niacinamde" in the product name and ingredients, "DIRECTONS" heading | 2.2 |
| A09 | Hair oil labelled "200 g" instead of 200 ml | 1.2 |
| A10 | No manufacturer address, licence number or customer care | 1.8, 1.9, 1.10 |
| A11 | MRP printed far smaller than the ingredient text, no "inclusive of all taxes" | 2.1, 1.4 |

---

## Screenshots

<table>
<tr>
<td width="50%"><b>Artworks: what is wrong and whose turn it is</b><br><img src="docs/screenshots/dashboard.png" alt="Dashboard"></td>
<td width="50%"><b>Each problem boxed on the artwork, with its rule</b><br><img src="docs/screenshots/artwork_findings.png" alt="Findings on the artwork"></td>
</tr>
<tr>
<td><b>Your turn: approve or reject, comment required</b><br><img src="docs/screenshots/review_panel.png" alt="Review panel"></td>
<td><b>A 4 px MRP caught (A11, rule 2.1)</b><br><img src="docs/screenshots/artwork_small_mrp.png" alt="Tiny MRP"></td>
</tr>
<tr>
<td><b>Hash-chained audit log, verified</b><br><img src="docs/screenshots/audit_log.png" alt="Audit log"></td>
<td><b>Version history: who, when, why, how long</b><br><img src="docs/screenshots/version_history.png" alt="Version history"></td>
</tr>
</table>

---

## How Each Requirement Is Met

| The brief asks for | Where it is |
|---|---|
| Know within minutes if an artwork is safe to print, and what is wrong where | Check runs on upload in about 1.5 s; problems boxed on the image with the rule |
| Export a check report for any artwork | **Download report** on every version: `GET /api/versions/{id}/report.csv` and `.json` |
| `output/check_results.csv` (`artwork,error_type,detail`) | [output/check_results.csv](output/check_results.csv), regenerated by `scripts/generate_check_results.py` |
| Full version history: final version, who approved or rejected and why | Version tabs and history timeline on each artwork |
| Who it is waiting on and how long each step took | "Your turn" list, "Waiting on … · 2d 23h", "took 3h" in the history |
| History can be trusted | Append-only, hash-chained audit log with a verify endpoint and a tamper test |
| Upload an artwork it has not seen | Product identified from the artwork; `POST /api/check` or the Upload page |
| A designer cannot approve their own artwork | 403 on the server (cards above, `test_uploader_cannot_approve_own_version`) |
| Never ready to print without every human approval | Status changes only after the print vendor approves step 5 |
| Every finding says which rule | `rule_id` is required on every finding; tested on all 13 artworks |
| Rules vs AI, explained | [CHOICES.md](CHOICES.md) and [BUILD_LOG.md](BUILD_LOG.md) |
| Real third-party integration over HTTP | ntfy.sh push notifications, with retries and backoff ([`app/notify.py`](backend/app/notify.py), `tests/test_integrations.py`) |
| Bad input handled | Empty, oversized (413) or non-image uploads, blank codes and unknown products are rejected before anything is stored |

---

## Live API: Real Responses

Captured from the deployed API. Each card shows the exact request and what the server returned. Nothing here changes any data.

**Checking and trust**

<table>
<tr>
<td width="50%"><img src="docs/screenshots/api/check.png" alt="POST /api/check"></td>
<td width="50%"><img src="docs/screenshots/api/artworks.png" alt="GET /api/artworks"></td>
</tr>
<tr>
<td><img src="docs/screenshots/api/audit-verify.png" alt="GET /api/audit/verify"></td>
<td><img src="docs/screenshots/api/health.png" alt="GET /api/health"></td>
</tr>
</table>

**Rules enforced on the server**: every one of these is refused before anything is written

<table>
<tr>
<td width="50%"><img src="docs/screenshots/api/own-approval.png" alt="Designer approves own upload"></td>
<td width="50%"><img src="docs/screenshots/api/out-of-turn.png" alt="Out of turn"></td>
</tr>
<tr>
<td><img src="docs/screenshots/api/reject-no-comment.png" alt="Reject without comment"></td>
<td><img src="docs/screenshots/api/override-no-reason.png" alt="Approve failed check without reason"></td>
</tr>
</table>

---

## Run It (one command)

```bash
git clone https://github.com/udayvimal/pilgrim-pack-artwork-checker.git && cd pilgrim-pack-artwork-checker
docker compose up --build        # → http://localhost:8000 (app + Postgres, demo data loaded)
```

**No Docker?** Needs Python 3.11+, Node 18+ and [Tesseract](https://github.com/tesseract-ocr/tesseract) on `PATH`.

```bash
cd backend && python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed --reset                                     # demo users, 8 products, A01 to A12
cd ../frontend && npm install && npm run build
cd ../backend && uvicorn app.main:app --port 8000              # → http://localhost:8000, docs at /docs
```

No API keys and no `.env` needed. Leave `DATABASE_URL` unset to use SQLite.

---

## API Reference

Full interactive docs: **[/docs](https://backend-production-3a977714.up.railway.app/docs)**. Send `X-User-Id` to act as a demo user.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Liveness |
| `GET` | `/api/users` · `/api/products` · `/api/rules` | Demo users, product master, rule sheet |
| `GET` | `/api/artworks` | Every artwork: latest version, status, whose turn, problems |
| `GET` | `/api/artworks/{id}` | Versions, findings with boxes, actions, timings |
| `POST` | `/api/artworks` | New artwork: `code`, optional `product_code`, `file` |
| `POST` | `/api/artworks/{id}/versions` | New version; restarts approval at step 1 |
| `POST` | `/api/versions/{id}/decision` | `{decision: approve or reject, comment}` |
| `GET` | `/api/versions/{id}/report.csv` · `.json` | Check report for that version |
| `GET` | `/api/versions/{id}/image` | The uploaded artwork |
| `POST` | `/api/check` | Check any image without storing it |
| `GET` | `/api/audit` · `/api/audit/verify` | Audit events with hashes / recompute the chain |
| `GET` | `/api/outbox` | Notifications sent to reviewers |

---

## Project Structure

```
backend/
  app/checker/      ocr.py (Tesseract, panels, tiny text) · engine.py (every rule)
  app/              main.py (API) · workflow.py (approval rules) · audit.py (hash chain) · notify.py
  rules/rules.yaml  every pattern, threshold and word list
  data/             rules.md · product_master.csv · 13 artworks (from the brief)
  scripts/          generate_check_results.py · make_charts.py · screenshots.py
  tests/            test_checker.py (13 artworks) · test_workflow.py (flow, permissions, tamper)
frontend/src/       React: pages/ · components/ · api.ts · format.ts · types.ts
output/             check_results.csv
docs/               brief.md · charts/ · screenshots/ · agent-guides/
```

## Deployment

**Live:** frontend on **Vercel**, API and OCR on **Railway** (Singapore), database on **Supabase** Postgres (Singapore) in its own `artwork` schema. `frontend/vercel.json` forwards `/api` to Railway, so there is no CORS setup. Details in [ARCHITECTURE.md](ARCHITECTURE.md).

## Quality Gates

```bash
cd backend  && python -m pytest -q               # → 35 passed
cd backend  && ruff check app scripts tests
cd frontend && npm run lint && npm run build
```

## Known Limitations

- Login is a demo user picker (`X-User-Id`). Roles are enforced on the server, but there is no password or SSO.
- Tables are created at startup; Alembic migrations come before real data.
- Flat digital artwork only, not photos of printed packs.
- The live backend runs on a Railway trial; it goes offline if the trial ends without a paid plan.
- Notifications are delivered on a background thread; a restart mid-delivery leaves the row marked not delivered (no retry worker yet).

**Running cost:** $0 for AI (no LLM calls), $0 for Supabase, Vercel and ntfy (free tiers), and Railway at about $5 a month after the trial. Full breakdown, decisions and lessons are in [BUILD_LOG.md](BUILD_LOG.md).

<div align="center">

**Built for the Pilgrim pack artwork checker assignment (Track 3).**

</div>
