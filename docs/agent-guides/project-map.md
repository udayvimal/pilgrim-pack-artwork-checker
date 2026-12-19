# Project map

```
backend/
  app/
    main.py            API endpoints and response shapes (artwork_out, version_out); serves frontend/dist
    workflow.py        upload_version, decide: step order, permissions, supersede, ready to print
    audit.py           append-only audit events, SHA-256 hash chain, verify
    notify.py          next-reviewer and rejection messages (SMTP or in-app outbox)
    models.py, db.py   SQLAlchemy models and session; tables created at startup
    settings.py        environment variables (DATABASE_URL, STORAGE_DIR, SMTP_*, APP_URL)
    seed.py            demo users, products and A01 to A12 with review history
    checker/
      ocr.py           panel split, crop, upscale, two Tesseract passes, tiny-text re-read
      engine.py        product identification and every rule check
      config.py        loads rules.yaml and the product master
  rules/rules.yaml     patterns, thresholds, word lists, OCR fixes
  data/                rules.md, product_master.csv, artworks/ (from the brief, read only)
  scripts/             generate_check_results.py (writes output/check_results.csv), screenshots.py
  tests/               test_checker.py (all 13 artworks), test_workflow.py (flow, permissions, audit)
frontend/src/
  App.tsx              header, demo user switcher, routes
  api.ts               fetch wrapper with X-User-Id
  types.ts             shared interfaces
  format.ts            dates, durations, plain-English problem labels
  components/          ArtworkCanvas (boxes on the image), StatusBadge, StepTracker
  pages/               Dashboard, ArtworkDetail, Upload, AuditLog, Notifications, Login
output/check_results.csv   required deliverable (artwork,error_type,detail)
docs/brief.md               original problem statement
```

## Main flows

- **Upload:** `POST /api/artworks` or `/api/artworks/{id}/versions` → `workflow.upload_version` → OCR and engine → findings stored on the version → audit event → design lead notified.
- **Review:** `POST /api/versions/{id}/decision` → `workflow.decide` checks turn, role, uploader and comment → audit event → next step or back to design.
- **Trust:** `GET /api/audit/verify` recomputes the hash chain from the first event.
- **Reports:** `GET /api/versions/{id}/report.csv` and `.json`.
