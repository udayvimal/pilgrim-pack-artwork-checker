# Build log

Track 3: pack artwork checker with a version tracker.
Live app: https://pack-artwork-checker.vercel.app · API docs: https://backend-production-3a977714.up.railway.app/docs

## The problem, in my own words

Before a pack goes to print, five people (design lead, brand, regulatory, QA, and the final sign-off) each check the artwork by eye against a rule sheet and a product master. The checks are dull and easy to miss: an MRP printed as 499 when the master says 449, a missing batch line, "200 g" on a product sold in ml, an ingredient list out of order, an MRP printed too small to read. Approvals happen in email and chat, so nobody can say which version is approved, who approved it, or whether the right people looked at it in the right order. A print run on the wrong artwork costs far more than the review does.

**Who I designed for:** the reviewers, not the designer. They need to open an artwork and see at once what is wrong, which rule it breaks and whose turn it is, without reading the whole pack. The designer needs one obvious way in: drop a file, and the check runs. Whoever later asks "who approved this?" needs a history they can trust.

## How it works

```
 Designer uploads PNG/JPG
          │
          ▼
 ┌──────────────────────┐     ┌────────────────────────────┐
 │ FastAPI  /api/...    │────▶│ Checker                    │
 │ validate file, role  │     │ Tesseract OCR (2 passes,   │
 │ and turn             │◀────│ panel split, tiny-text     │
 └─────────┬────────────┘     │ re-read) → rules.yaml +    │
           │                  │ product_master.csv          │
           │                  └────────────────────────────┘
           ▼
 ┌──────────────────────┐   after commit, background thread
 │ Postgres (Supabase)  │──────────────────────────────┐
 │ artworks, versions,  │                              ▼
 │ reviews, outbox,     │                  ┌────────────────────┐
 │ hash-chained audit   │                  │ ntfy.sh (HTTP POST)│
 └─────────┬────────────┘                  │ "Your turn: A03 v1"│
           │                               │ retries 429/5xx    │
           ▼                               └────────────────────┘
 React app (Vercel): upload → findings with rule ids → 5-step review → audit
```

1. The designer uploads a flat artwork. The server rejects empty, oversized and non-image files before anything is stored.
2. OCR reads the image, and the rule engine produces findings. Each finding has an error type, a rule id, the printed text and the expected value.
3. The version enters review at the design lead step. Each step approves or rejects, in order, and the server enforces the order.
4. Each change of turn writes an outbox row and pushes a notification to the next reviewer through ntfy.
5. Every action is appended to a hash-chained audit log, and `/api/audit/verify` recomputes the chain.

## Key decisions

| Decision | Options considered | Chose | Why |
|---|---|---|---|
| How to check text | LLM / vision model; OCR + fixed rules | OCR + rules | Each finding must cite a rule and give the same answer every time. The rules are lookups and patterns. No key, $0 per check, works offline |
| Where rules live | In code; config file | `rules.yaml` + `product_master.csv` | The business can change a threshold or word list without a deploy |
| Workflow enforcement | Hide buttons in the UI; server checks | Server (403/409/400) | The UI is only a client: anyone can call the API |
| Audit history | Plain log table; append-only + hash chain; external ledger | Append-only + hash chain | Tampering is detectable with no extra service. An external head-hash anchor is noted as next |
| Third-party integration | SMTP email; Slack webhook; ntfy.sh | ntfy.sh over HTTP, with SMTP as a fallback | Free, no account needed for a reviewer to subscribe, works on a phone, a real HTTP API with real failure modes |
| When to notify | Inside the request; after commit in the background; a queue worker | After commit, background thread, status stored | A slow or failing provider never blocks or rolls back an approval. A queue is the next step at scale |
| Database | SQLite; Postgres | Postgres on Supabase (SQLite for local and tests) | A real hosted database, a dedicated least-privilege role, and a schema not exposed by Supabase's Data API |
| Hosting | One container; Vercel + Railway | Vercel (frontend) + Railway (API, Docker for Tesseract) | Tesseract needs a real container. The static frontend is free on Vercel |
| Login | Real auth; demo user picker | Demo picker sending `X-User-Id` | Makes the 5-role flow testable in a minute. The roles are still enforced server-side. Real auth is next |

## Rules versus AI

**Every check is a fixed rule. OCR is the only machine learning step (Tesseract's LSTM model).**

Reasons:

- **Every finding has to cite a rule, and a reviewer has to trust it.** A regex for "Batch No." or a comparison of MRP 499 against 449 is exact and explainable. It also gives the same answer every time. An LLM saying "looks fine" is none of those things.
- **The rules are mostly lookups.** Net quantity, MRP and ingredient order all come from the product master. Required declarations, banned words and spelling are patterns and string distance. A model would add cost and latency without catching more.
- **No API key, no per check cost, works offline.** The check runs in about 1.5 s on CPU, and the whole thing deploys as one container.
- **The business can change the rules.** Every pattern, threshold and word list is in `backend/rules/rules.yaml`, not in code.

Where AI would genuinely help, and where I'd add it next:

- **Paraphrased claims (rule 3.1).** Today a printed claim passes if it is close to an approved claim (RapidFuzz `token_set_ratio` ≥ 85). Banned medical and absolute words are always caught by word lists. A true rewording such as "adds glow" for "boosts radiance" would be flagged as `UNAPPROVED_CLAIM` for a human to clear. That is the safe direction, but a small embedding or LLM similarity check would reduce those flags. It should only ever downgrade a flag to "probably approved, confirm", never silently pass a claim.
- **Photos of printed packs.** Perspective, glare and curved surfaces need a stronger OCR or vision model than Tesseract.

## OCR decisions (most of the time went here)

The first plain Tesseract run was not usable. I fixed it one artwork at a time:

| Problem seen | Fix |
|---|---|
| Lines from the front and back panels merged into one line | Split the image at the gutter: the widest run of background coloured columns in the middle 30% to 70% |
| Garbage text on the front panels of A05, A06 and A11, and A04's title read out of order | The dashed panel border confused page layout, so each panel is cropped just inside the border |
| Small back panel text misread | Panels are scaled up 2x before OCR |
| "200 ml" on the coloured front was missed | Second pass in sparse text mode (psm 11). Words that don't overlap the first pass and have confidence ≥ 50 are added |
| A11's MRP came out as "NEW 640.00" | It was printed about 4 px tall. Tiny lines are read again at 6x, giving "649.00" and a correct `MRP_TEXT_TOO_SMALL` finding instead of a wrong "MRP missing" |
| Common slips: `!` or `\|` for l, "mi" for ml, "Mig." for Mfg. | A short `ocr_fixes` list in rules.yaml, applied before matching |

**Legibility rule 2.1.** Text height is the median word height of a line. The MRP and net quantity must be at least 0.7x the median ingredient line height. Correct artworks print the MRP at about 9 px against 11 to 12 px for ingredients, which is visibly the same size class. A strict 1.0 ratio raised false alarms on every correct pack. A11 at about 4 px against 12 px is caught clearly.

**Low confidence.** If a line that decides a finding is read at confidence below 60, the app adds a `NEEDS_MANUAL_CHECK` warning instead of trusting it. Warnings show in the app and the per version reports. They are left out of `check_results.csv`, which lists problems only.

## Workflow decisions

- **Order and permissions are enforced on the server**, not by hiding buttons:
  - Reviewing out of turn returns 403.
  - The uploader cannot decide on their own version.
  - Designers cannot review, and reviewers cannot upload.
- **A rejection requires a comment.** Approving a version that failed the automated check also requires a written reason, so overriding the checker leaves a trace.
- **A new version supersedes the one in review** and restarts at the design lead step.
- **When a version becomes ready to print, the previous ready version is marked superseded**, so only one version is ever ready.
- **Timing.** Each version stores when its current step started, and each action stores how long it waited. The dashboard shows time in step, and the history shows "took 3h".

## Trustworthy history

`audit_events` is append only:

- An SQLAlchemy listener raises on any update or delete.
- Each row stores `sha256(previous_hash + canonical JSON of the event)`.
- `GET /api/audit/verify` recomputes the chain.

A test edits a row with raw SQL, bypassing the ORM, and confirms the verify call reports the chain as broken at that row. A database admin could still rewrite the whole chain. The fix for that is to publish the head hash somewhere outside the database, for example in a daily email or object storage with retention. I note it here and did not build it.

## Third-party integration: ntfy push notifications

- When a version reaches a reviewer's step, or is rejected or ready to print, `notify.send()` writes an outbox row (channel `ntfy`, `email` or `log`).
- The rows are delivered only after the database transaction commits (an SQLAlchemy `after_commit` hook). A rolled-back action sends nothing.
- Delivery runs on a background thread with a 5 s timeout (3 s connect). Any 429, 5xx or network error is retried 3 times with exponential backoff (0.5 s, 1 s). A 4xx is not retried, because it means our request is wrong.
- The outcome is stored on the outbox row (`delivered`), and the Notifications page shows "Pushed to phone (ntfy)" or "Push pending or failed".
- `NTFY_TOPIC` is a random topic set only in Railway's variables, never in the repo. Without it, the app falls back to SMTP if configured, otherwise to a log entry.
- Tests use `httpx.MockTransport`: 503, 503, 200 → delivered after 3 calls. 400 → 1 call, not delivered. Connection errors → 3 calls, not delivered. Notifications are sent only after commit.

## Cases handled

From the brief and the 13 artworks: wrong MRP, missing MRP, MRP too small (A11, about 4 px), wrong or missing net quantity, wrong unit (g vs ml), missing batch / mfg / expiry / FSSAI-style declarations, ingredient order, banned and unapproved claims, spelling, product identified from the artwork when no code is given.

Ones I found while building:

- **Tiny text is misread rather than missing.** A11's MRP first read as "NEW 640.00", which would have been reported as "MRP wrong". Tiny lines are re-read at 6x and reported as `MRP_TEXT_TOO_SMALL`.
- **OCR slips** (`!` or `|` for l, "mi" for ml, "Mig." for Mfg.) caused false alarms. They are fixed by a short list in rules.yaml.
- **A strict text-size rule flagged every correct pack.** The MRP is legitimately a bit smaller than the ingredients, so the threshold is 0.7x the median ingredient height.
- **Low OCR confidence** on a deciding line → `NEEDS_MANUAL_CHECK` warning rather than a confident wrong answer.
- **A new upload while v1 is in review** supersedes v1 and restarts at the design lead step.
- **Two versions ready to print** is impossible: the older one is superseded.
- **Approving a version the checker failed** needs a written reason. **Rejecting** needs a comment.
- **The uploader reviewing their own version**, or anyone reviewing out of turn → 403.
- **Duplicate artwork code** → 409. **Blank code** or **unknown product** → 400.
- **Non-image, empty or oversized file** (over `MAX_UPLOAD_MB`, 413) → rejected before storage. No half-created artwork, and the version in review is not superseded.
- **The notification provider is down or slow** → the review still succeeds, the delivery is retried, and a failure is visible on the Notifications page.
- **Someone edits the audit table directly** → `/api/audit/verify` reports the first broken row.

## Testing

- `test_checker.py` runs the engine on all 13 artworks and asserts the exact set of error types for each. That gives zero false alarms on A01, A02_v2, A08 and A12. It also checks that every finding has a rule id, that spelling details name the misspelt word, and that the product is identified correctly.
- `test_workflow.py` covers:
  - the full review: v1 rejected by regulatory with a comment, v2 approved through all five steps
  - order enforcement
  - "designer approves own artwork" (403)
  - role checks
  - a single ready version
  - supersede behaviour
  - notifications
  - audit tamper detection
- Manual end to end: an unseen artwork (A01 with the batch line painted out) was uploaded through the API. It was caught as `BATCH_NUMBER_MISSING`, then rejected, fixed in v2 and approved by all five roles, and the audit chain stayed valid.
- `docker compose up` was run against Postgres 16: seed, OCR inside the container, the API and the frontend all worked, and the chain verified after a restart.
- `test_integrations.py` covers ntfy retries and non-retries, delivery only after commit, and the upload and input validation above.
- 35 tests in total, run with `pytest -q`. `scripts/generate_check_results.py` regenerates `output/check_results.csv`, and it matches the committed file.

## What didn't work, and where I had to correct the AI

I used Claude as a coding assistant. These are the places where its first attempt was wrong, or where something failed and had to be fixed:

- **OCR out of the box was unusable** (merged panels, the dashed border read as text). Each fix in the OCR table came from looking at a specific artwork's output, not from a general setting.
- **The first text-size rule** used a 1.0 ratio, and it flagged every correct pack. I checked the actual pixel heights and set 0.7.
- **Railway deploy failed** with "Your plan can only deploy to a single region". The generated config had two regions, and I removed the extra one.
- **Vercel served a blank `public/` folder** because the framework wasn't detected. The fix was to set the framework, build command and output folder in `vercel.json`.
- **A Windows encoding problem truncated a React file** during an automated edit. I restored it from git, and all later edits are written as UTF-8.
- **An evidence screenshot mislabelled a 403.** It said "uploader cannot approve own version", but the real reason was "designers never review". I corrected the label to say what the server actually checked.
- **The dashboard showed "0 artworks" while loading.** I added a loading state.
- **A test for notifications patched Python's global `threading.Thread`.** This broke Tesseract's subprocess. The fix was a small patchable `_run_in_background` hook.
- **The first UI had too many nested screens.** I simplified it to one list, with upload at the top, and one artwork page showing status, findings and review together.

## What's missing or fragile, and what's next

- **Login is a demo user picker.** Next: magic link or OAuth, with the role stored on the user.
- **No migrations.** Tables are created at startup. Next: add Alembic before real data.
- **OCR is tuned for flat digital artwork.** Photos of printed packs (glare, curves) need a stronger OCR or vision model.
- **Paraphrased claims** are flagged for a human rather than matched semantically. Next: an embedding check that may only downgrade a flag, never pass one silently.
- **Notifications use a background thread.** A restart mid-delivery loses that attempt (the row stays "not delivered"). Next: a small worker that retries undelivered outbox rows.
- **The audit head hash isn't anchored outside the database**, so a database admin could rewrite the whole chain.
- **Uploaded files are stored on the Railway volume.** At scale they should go to object storage.
- **Single tenant**, and no rate limiting.

## Rough running cost

| Item | Cost |
|---|---|
| LLM / AI API calls | $0: none are made |
| OCR | $0: Tesseract on the API's CPU, about 1.5 s per artwork |
| Railway (API container + volume) | Trial credit now. Measured usage was about $0.40 over the first days. Hobby plan $5/month afterwards, which covers this load |
| Supabase Postgres | $0 (free tier, 500 MB) |
| Vercel (frontend) | $0 (Hobby) |
| ntfy.sh | $0 (public server, free tier) |
| **Total** | **About $0 during review, about $5/month after.** Per check: well under $0.001 of CPU |

## Required outputs

- `output/check_results.csv`: one row per problem per artwork (`artwork,error_type,detail`), or `NONE` for a clean artwork. Regenerate it with `cd backend && python scripts/generate_check_results.py`.
- Per-version reports: "Download report" on each artwork page, or `GET /api/versions/{id}/report.csv` (or `.json`).
- Evidence: `docs/screenshots/` (UI and live API calls), `docs/charts/problems_by_artwork.png`.

## AI tools used

Claude (Anthropic), through Claude Code, as a coding assistant: scaffolding, debugging the OCR cases, deployment config, and drafting docs. I made the design decisions, checked every finding against the artworks, wrote the tests from the rule sheet, and corrected it where listed above. The app itself makes no LLM calls.
