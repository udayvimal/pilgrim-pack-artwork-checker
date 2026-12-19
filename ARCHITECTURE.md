# Architecture

## 1. System overview

```mermaid
flowchart LR
    U[Reviewer's browser] -->|HTTPS| V[Vercel<br/>React app]
    V -->|/api rewrite| R[Railway, Singapore<br/>FastAPI + Tesseract]
    R -->|SQLAlchemy, pooler| S[(Supabase Postgres<br/>schema: artwork)]
    R --> F[(Railway volume<br/>artwork images)]
    R -.->|HTTPS after commit, retries| N[ntfy.sh<br/>push to reviewer]
    R -.->|SMTP fallback| M[Email]
```

| Part | Runs on | Holds |
|---|---|---|
| Frontend | Vercel (static) | React 19, TypeScript, Tailwind. Calls relative `/api/...` paths only |
| Backend | Railway, one Docker container | API, OCR, rule engine, workflow, audit chain, notifications |
| Database | Supabase Postgres, own `artwork` schema and login | Users, products, artworks, versions, review actions, audit events, outbox |
| Files | Railway volume `/app/backend/storage` | Uploaded artwork images, addressed by SHA-256 |

Locally the same backend uses SQLite and also serves the built frontend, so one process runs everything. `docker compose up` swaps in Postgres.

## 2. Backend components

```
app/main.py          HTTP layer: endpoints, response shapes, serves frontend/dist
app/workflow.py      every workflow rule (upload, decide, supersede, ready to print)
app/audit.py         append-only hash chain: record(), verify()
app/notify.py        next reviewer / rejection messages: ntfy push (HTTP, retries), SMTP or outbox
app/checker/ocr.py   image → words and lines with boxes and confidence
app/checker/engine.py  lines + rules.yaml + product master → findings with rule ids
rules/rules.yaml     every pattern, threshold and word list
```

`main.py` stays thin. Rules live in `workflow.py`, so the API is the only way in and every rule applies to the UI, `curl` and tests alike.

## 3. Request flow: upload a version

```mermaid
sequenceDiagram
    participant D as Designer
    participant API as FastAPI
    participant OCR as ocr.py
    participant E as engine.py
    participant DB as Postgres
    D->>API: POST /api/artworks/{id}/versions (image)
    API->>API: role may upload? store file by SHA-256
    API->>OCR: read_image()
    OCR-->>API: lines (front / back panel, boxes, confidence)
    API->>E: check(lines, product master, rules.yaml)
    E-->>API: findings, each with rule_id
    API->>DB: new version (step 1), supersede older in-review version
    API->>DB: audit: version_uploaded, automated_check
    API->>DB: outbox: "your turn" to design lead
    API-->>D: artwork with versions and findings
```

About 1.5 s per artwork on CPU, almost all of it Tesseract.

## 4. Request flow: approve or reject

```mermaid
flowchart TD
    A[POST /api/versions/id/decision] --> B{version in review?}
    B -- no --> X1[409]
    B -- yes --> C{user's role is the current step?}
    C -- no --> X2[403 waiting on ...]
    C -- yes --> D{user uploaded this version?}
    D -- yes --> X3[403 cannot review own upload]
    D -- no --> E{reject without comment, or approve a failed check without reason?}
    E -- yes --> X4[400]
    E -- no --> F[review_action + audit event]
    F --> G{reject?}
    G -- yes --> H[status rejected, designer notified]
    G -- no --> I{last step?}
    I -- no --> J[next step, next reviewer notified]
    I -- yes --> K[ready_to_print, previous ready version superseded]
```

Every refusal happens before anything is written.

## 5. Data model

```mermaid
erDiagram
    artworks ||--o{ versions : has
    products ||--o{ artworks : "identified as"
    versions ||--o{ review_actions : receives
    users ||--o{ versions : uploads
    users ||--o{ review_actions : decides
    users ||--o{ outbox : "is told"
    audit_events }o--|| users : actor
```

| Table | Key fields |
|---|---|
| `versions` | `number`, `status` (in_review, rejected, ready_to_print, superseded), `step`, `step_started_at`, `check` (JSON findings), `check_passed`, `file_sha256` |
| `review_actions` | `step`, `decision`, `comment`, `waited_seconds` (time the step took) |
| `audit_events` | `action`, `actor_id`, `payload`, `prev_hash`, `hash` |

## 6. Trust: the audit chain

Each event stores `sha256(prev_hash + canonical JSON of the event)`. The first event chains from 64 zeros.

- The ORM raises on any update or delete of `audit_events`.
- `GET /api/audit/verify` recomputes the chain and returns the first broken event.
- A test edits a row with raw SQL, bypassing the ORM, and the verify call reports it.

Limit: someone with full database access could rewrite the whole chain. Publishing the head hash outside the database (daily email, object storage with retention) closes that.

## 7. Security model

| Concern | Control |
|---|---|
| Who may do what | Server-side checks in `workflow.py`; tests cover each refusal |
| Identity | Demo user picker sending `X-User-Id`. Not real authentication (see Limits) |
| Database exposure | Own Postgres login and `artwork` schema, which Supabase's public Data API does not expose |
| Secrets | Only in Railway variables. `.env` is never read or committed |
| Files | Stored by content hash, served only through the API |

## 8. Limits and next steps

- **Authentication:** replace the demo picker with OAuth or magic links; keep the role on the user.
- **Migrations:** tables are created at startup; add Alembic before real data.
- **Concurrency:** two audit events written at the same instant could read the same previous hash. A database lock on append, or a single writer, fixes it at higher volume.
- **Scale:** OCR is CPU bound and synchronous. At volume, move checks to a worker queue and return the version as "checking".
