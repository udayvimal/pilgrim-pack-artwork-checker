# Choices: considered X, built Y

The decisions that shaped this app, what else was on the table, and why. The detail behind each is in [BUILD_LOG.md](BUILD_LOG.md).

---

### 1. Checking: an LLM reads the label → fixed rules plus OCR

- **Considered:** sending the artwork to a vision or language model and asking whether it is safe to print.
- **Built:** Tesseract OCR, then every check as a rule in `rules.yaml` against the product master. The app makes no LLM calls and needs no API key.
- **Why:** every finding must cite a rule and give the same answer every time. "MRP Rs 499, master says Rs 449" is a lookup, not a judgement. Rules also cost nothing per check, work offline and run in about 1.5 s.

### 2. Workflow rules: hide buttons in the UI → enforce on the server

- **Considered:** showing Approve only to the right role.
- **Built:** `workflow.decide` refuses out-of-turn, wrong-role and own-upload decisions with 403, and missing comments with 400.
- **Why:** a hidden button is bypassed by one `curl`. The brief tests exactly this ("can a designer approve their own artwork?").

### 3. History: a normal table → an append-only hash chain

- **Considered:** a log table with timestamps.
- **Built:** each event stores the hash of the previous one; the ORM refuses edits; `/api/audit/verify` recomputes the chain.
- **Why:** "nobody can quietly change an approval" needs proof, not a policy. A raw SQL edit is caught, and a test shows it.

### 4. OCR: one Tesseract pass on the whole image → panel-aware passes

- **Considered:** plain `image_to_string` on the artwork.
- **Built:** split front and back panels at the gutter, crop inside the dashed border, upscale 2x, read in page mode and sparse mode, re-read tiny lines at 6x.
- **Why:** the plain pass merged lines across panels, missed "200 ml" on a coloured front, and read A11's 4 px MRP as "NEW 640.00".

### 5. Legibility (rule 2.1): MRP at least as tall as ingredient text → at least 0.7x

- **Considered:** a strict 1.0 height ratio.
- **Built:** 0.7x the median ingredient line height, set in `rules.yaml`.
- **Why:** digits read shorter than mixed-case text at the same point size, so 1.0 flagged every correct pack. A11's MRP, at a third of the height, is still caught.

### 6. Unclear reads: guess → ask a human

- **Considered:** trusting whatever OCR returns.
- **Built:** a line that decides a finding but was read below 60% confidence adds `NEEDS_MANUAL_CHECK` instead of a pass or a fail.
- **Why:** a wrong "missing MRP" wastes a reviewer's time; a wrong pass prints a bad batch. Saying "check this by eye" is honest.

### 7. Claims: exact match → fuzzy match, unsafe direction only

- **Considered:** requiring printed claims to match the approved list word for word.
- **Built:** RapidFuzz `token_set_ratio` ≥ 85 passes; banned medical and absolute words are always caught by word lists.
- **Why:** small wording differences should not block print, but anything unclear goes to a human as `UNAPPROVED_CLAIM`. It never silently passes.

### 8. Hosting: one free tier for everything → Vercel + Railway + Supabase

- **Considered:** a single container with SQLite.
- **Built:** a static frontend on Vercel, the API and OCR on Railway, Postgres on Supabase in its own schema, all in Singapore.
- **Why:** data survives redeploys, the database sits next to the API, and Supabase's public API cannot see the app's tables. Locally it is still one process with SQLite.
