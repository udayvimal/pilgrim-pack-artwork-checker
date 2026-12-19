from __future__ import annotations

import logging
import smtplib
import threading
import time
from email.message import EmailMessage

import httpx
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from . import settings
from .models import Outbox, User

log = logging.getLogger(__name__)

PENDING = "pending_notifications"
RETRY_STATUSES = {429, 500, 502, 503, 504}


def send(db: Session, user: User, subject: str, body: str) -> Outbox:
    channel = "ntfy" if settings.NTFY_TOPIC else "email" if settings.SMTP_HOST else "log"
    row = Outbox(to_user_id=user.id, subject=subject, body=body, channel=channel)
    db.add(row)
    db.flush()
    if channel != "log":
        db.info.setdefault(PENDING, []).append(row.id)
    log.info("notify %s via %s: %s", user.email, channel, subject)
    return row


# Deliver only after the review is committed, off the request thread, so a slow or failing
# provider never blocks or undoes an approval.
@event.listens_for(Session, "after_commit")
def _deliver_after_commit(session: Session) -> None:
    ids = session.info.pop(PENDING, [])
    if ids:
        _run_in_background(ids)


def _run_in_background(ids: list[int]) -> None:
    threading.Thread(target=deliver, args=(ids,), daemon=True).start()


@event.listens_for(Session, "after_rollback")
def _drop_pending(session: Session) -> None:
    session.info.pop(PENDING, None)


def deliver(ids: list[int]) -> None:
    from .db import SessionLocal

    with SessionLocal() as db, httpx.Client(timeout=httpx.Timeout(5.0, connect=3.0)) as client:
        for row in db.scalars(select(Outbox).where(Outbox.id.in_(ids))):
            row.delivered = post_ntfy(client, row) if row.channel == "ntfy" else send_email(row)
        db.commit()


def post_ntfy(client: httpx.Client, row: Outbox, attempts: int = 3, backoff: float = 0.5) -> bool:
    payload = {
        "topic": settings.NTFY_TOPIC,
        "title": f"{row.to_user.name}: {row.subject}"[:250],
        "message": row.body,
        "tags": ["label"],
        "click": settings.APP_URL,
    }
    for attempt in range(1, attempts + 1):
        try:
            r = client.post(settings.NTFY_URL, json=payload)
            if r.status_code < 300:
                return True
            if r.status_code not in RETRY_STATUSES:
                log.warning("ntfy rejected notification %s: %s %s", row.id, r.status_code, r.text[:200])
                return False
            reason = f"HTTP {r.status_code}"
        except httpx.TransportError as exc:
            reason = type(exc).__name__
        log.warning("ntfy attempt %s/%s for notification %s failed: %s", attempt, attempts, row.id, reason)
        if attempt < attempts:
            time.sleep(backoff * 2 ** (attempt - 1))
    return False


def send_email(row: Outbox) -> bool:
    try:
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = settings.SMTP_FROM, row.to_user.email, row.subject
        msg.set_content(row.body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as s:
            s.starttls()
            if settings.SMTP_USER:
                s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
        return True
    except (OSError, smtplib.SMTPException) as exc:
        log.warning("email to %s failed: %s", row.to_user.email, exc)
        return False
