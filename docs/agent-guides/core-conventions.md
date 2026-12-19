# Core conventions

## Frontend (TypeScript, React)

- **Imports use the `@/` alias** for anything in `src`: `import { api } from "@/api"`, never `../api`. Configured in `vite.config.ts` and `tsconfig.app.json`.
- **Components and helpers are `const` arrow functions**, not `function` declarations.
  ```tsx
  interface StepTrackerProps { version: Version; steps: Step[] }

  export const StepTracker = ({ version, steps }: StepTrackerProps) => { ... };
  ```
  Pages are `const Page = (...) => { ... }` with `export default Page;` at the end of the file.
- **Prefer `interface` for object shapes**: props (`<Name>Props`), API payloads and shared models in `src/types.ts`. Use `type` only for unions and aliases, such as `Role` or `Filter`.
- **Shared API shapes live in `src/types.ts`**, and the API is called through `api()` in `src/api.ts`, which adds the `X-User-Id` header.
- **Users see plain language.** Show findings with `problemLabel()` from `src/format.ts`, never raw `UPPER_SNAKE` codes. Always show the rule number next to a finding.
- **Keep screens simple.** Show what is wrong and whose turn it is without extra clicks. Avoid duplicate counters, decorative badges and technical detail (hashes, OCR confidence) on the main screens.
- **Styling** is Tailwind utilities plus the small component classes in `src/index.css` (`card`, `btn-*`, `input`). Reuse them before adding new ones.

## Backend (Python, FastAPI)

- Type hints on public functions. Business rules live in `workflow.py`; endpoints in `main.py` stay thin.
- Raise `WorkflowError(message, status)` for rule violations, so the API returns a clear message the UI can show as is.
- New checker behaviour gets a pattern or threshold in `rules/rules.yaml` and an `error_type` in `UPPER_SNAKE_CASE`, plus a label in `frontend/src/format.ts`.
- Every finding must carry `rule_id`, `error_type`, `detail`, `severity` and, when known, `panel` and `box`.
- Response changes are additive. Existing fields are relied on by tests, reports and the frontend.

## Tests

- New workflow or permission rules get a test in `tests/test_workflow.py`.
- New checker rules get an expectation in `tests/test_checker.py` for the affected artworks. Correct artworks (A01, A02_v2, A08, A12) must stay at zero findings.
