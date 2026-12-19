"""Usage: python scripts/screenshots.py [APP_URL] [API_URL]

Captures the README screenshots from the running app (APP_URL) and request/response
cards from real API calls (API_URL). API calls are read-only or refused, so no data changes.
"""
from __future__ import annotations

import html
import json
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
API = sys.argv[2] if len(sys.argv) > 2 else APP
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "screenshots"
ARTWORKS = ROOT / "backend" / "data" / "artworks"


def call(method: str, path: str, user: int | None = None, body: dict | None = None,
         file: Path | None = None, base: str = API) -> tuple[int, object]:
    headers = {"X-User-Id": str(user)} if user else {}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if file is not None:
        boundary = uuid.uuid4().hex
        data = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{file.name}\"\r\n"
                f"Content-Type: image/png\r\n\r\n").encode() + file.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)


def card(page: Page, name: str, title: str, method: str, path: str, status: int, response: object,
         request: str | None = None) -> None:
    ok = status < 400
    req_block = (f'<div class="sec">Request</div><pre>{html.escape(request)}</pre>' if request else "")
    page.set_content(f"""<html><head><style>
      body {{ margin: 0; padding: 16px; font: 14px Inter, 'Segoe UI', system-ui, sans-serif; color: #18181b; background: #fff; }}
      .c {{ width: 860px; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden; }}
      .t {{ padding: 12px 16px; font-weight: 600; }}
      .u {{ display: flex; align-items: center; gap: 10px; padding: 10px 16px; background: #f4f4f5; border-top: 1px solid #e4e4e7;
            font: 13px ui-monospace, Consolas, monospace; }}
      .m {{ padding: 2px 8px; border-radius: 4px; color: #fff; font-weight: 700; font-size: 11px; background: {'#2563eb' if method == 'GET' else '#16a34a'}; }}
      .s {{ margin-left: auto; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 12px;
            background: {'#dcfce7' if ok else '#fee2e2'}; color: {'#15803d' if ok else '#b91c1c'}; }}
      .sec {{ padding: 10px 16px 0; border-top: 1px solid #f4f4f5; font-size: 11px; font-weight: 600; letter-spacing: .05em;
              text-transform: uppercase; color: #71717a; }}
      pre {{ margin: 0; padding: 8px 16px 14px; font: 12.5px ui-monospace, Consolas, monospace; color: #1e3a8a; white-space: pre-wrap; }}
    </style></head><body><div class="c" id="card">
      <div class="t">{html.escape(title)}</div>
      <div class="u"><span class="m">{method}</span>{html.escape(API + path)}<span class="s">{status}</span></div>
      {req_block}<div class="sec">Response</div><pre>{html.escape(json.dumps(response, indent=2, ensure_ascii=False))}</pre>
    </div></body></html>""")
    page.locator("#card").screenshot(path=OUT / "api" / f"{name}.png")


def api_cards(page: Page) -> None:
    (OUT / "api").mkdir(parents=True, exist_ok=True)
    arts = {a["code"]: a for a in call("GET", "/api/artworks")[1]}
    a03 = arts["A03"]["latest"]

    status, body = call("GET", "/api/health")
    card(page, "health", "Health check", "GET", "/api/health", status, body)

    status, body = call("POST", "/api/check", file=ARTWORKS / "A06_Matte_Sunscreen_SPF_50.png")
    body["findings"] = [{k: f[k] for k in ("rule_id", "error_type", "detail", "panel")} for f in body["findings"]]
    card(page, "check", "Check an artwork it has never seen (nothing is stored)", "POST", "/api/check", status, body,
         "multipart/form-data  file=A06_Matte_Sunscreen_SPF_50.png")

    status, body = call("GET", "/api/artworks")
    body = [{k: a[k] for k in ("code", "product_name", "version_count", "ready_version")}
            | {"latest": {k: a["latest"][k] for k in ("number", "status", "waiting_on_label", "problems")}} for a in body[:3]]
    card(page, "artworks", "Artworks: whose turn it is and what is wrong (first 3)", "GET", "/api/artworks", status, body)

    status, body = call("GET", "/api/audit/verify")
    card(page, "audit-verify", "Audit chain recomputed from the first event", "GET", "/api/audit/verify", status, body)

    path = f"/api/versions/{a03['id']}/decision"
    status, body = call("POST", path, user=a03["uploaded_by"]["id"], body={"decision": "approve", "comment": "looks fine"})
    card(page, "own-approval", "Designer tries to approve their own upload: refused (designers never review)", "POST", path, status, body,
         'X-User-Id: uploader (designer)\n{"decision": "approve", "comment": "looks fine"}')

    status, body = call("POST", path, user=6, body={"decision": "approve", "comment": "skip ahead"})
    card(page, "out-of-turn", "Quality approves before the design lead: refused", "POST", path, status, body,
         'X-User-Id: 6 (quality)\n{"decision": "approve", "comment": "skip ahead"}')

    status, body = call("POST", path, user=3, body={"decision": "reject", "comment": ""})
    card(page, "reject-no-comment", "Reject without a comment: refused", "POST", path, status, body,
         'X-User-Id: 3 (design lead)\n{"decision": "reject", "comment": ""}')

    status, body = call("POST", path, user=3, body={"decision": "approve", "comment": ""})
    card(page, "override-no-reason", "Approve a failed check without a reason: refused", "POST", path, status, body,
         'X-User-Id: 3 (design lead)\n{"decision": "approve", "comment": ""}')


def ui(page: Page) -> None:
    users = {u["role"]: u for u in call("GET", "/api/users", base=APP)[1]}
    arts = {a["code"]: a["id"] for a in call("GET", "/api/artworks", base=APP)[1]}

    def as_role(role: str) -> None:
        page.evaluate("u => localStorage.setItem('artwork-checker-user', JSON.stringify(u))", users[role])

    def shot(name: str, url: str, wait: str, full: bool = False) -> None:
        page.goto(APP + url)
        page.wait_for_selector(f"text={wait}")
        page.wait_for_timeout(500)
        page.screenshot(path=OUT / f"{name}.png", full_page=full)

    page.goto(APP + "/")
    page.evaluate("localStorage.clear()")
    shot("login", "/", "Choose a demo user")

    as_role("regulatory")
    shot("dashboard", "/", "A12")
    shot("artwork_findings", f"/artworks/{arts['A07']}", "Spelling mistake")
    shot("artwork_small_mrp", f"/artworks/{arts['A11']}", "MRP printed too small")
    page.get_by_text("MRP printed too small").click()
    page.wait_for_timeout(300)
    page.screenshot(path=OUT / "artwork_small_mrp.png")
    shot("version_history", f"/artworks/{arts['A02']}", "History", full=True)
    shot("audit_log", "/audit", "Chain verified")
    shot("notifications", "/notifications", "Notifications")

    as_role("design_lead")
    shot("review_panel", f"/artworks/{arts['A03']}", "Your turn")

    as_role("designer")
    shot("upload", "/upload", "Upload a new artwork")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ui(browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5))
        api_cards(browser.new_page(viewport={"width": 900, "height": 600}, device_scale_factor=1.5))
        browser.close()
    print("saved to", OUT)


if __name__ == "__main__":
    main()
