import httpx
import pytest
from test_workflow import as_, client, upload  # noqa: F401

from app import notify, settings
from app.models import Outbox, User


def _row():
    return Outbox(id=1, subject="Your turn: A03 v1", body="Review it", channel="ntfy",
                  to_user=User(name="Riya", email="riya@example.com", role="design_lead"))


def _client(statuses):
    calls = []

    def handler(request):
        calls.append(request)
        status = statuses[min(len(calls), len(statuses)) - 1]
        if status == "error":
            raise httpx.ConnectError("down")
        return httpx.Response(status)

    return httpx.Client(transport=httpx.MockTransport(handler)), calls


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    monkeypatch.setattr(notify.time, "sleep", lambda _: None)


def test_ntfy_retries_server_errors_then_succeeds():
    c, calls = _client([503, 503, 200])
    assert notify.post_ntfy(c, _row()) is True
    assert len(calls) == 3


def test_ntfy_does_not_retry_a_bad_request():
    c, calls = _client([400])
    assert notify.post_ntfy(c, _row()) is False
    assert len(calls) == 1


def test_ntfy_gives_up_after_network_errors():
    c, calls = _client(["error"])
    assert notify.post_ntfy(c, _row()) is False
    assert len(calls) == 3


def test_ntfy_payload(monkeypatch):
    monkeypatch.setattr(settings, "NTFY_TOPIC", "team-topic")
    c, calls = _client([200])
    notify.post_ntfy(c, _row())
    body = calls[0].read().decode()
    assert '"topic":"team-topic"' in body.replace(" ", "")
    assert "Riya: Your turn: A03 v1" in body


def test_notifications_are_delivered_only_after_commit(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "NTFY_TOPIC", "team-topic")
    delivered = []
    monkeypatch.setattr(notify, "_run_in_background", delivered.append)
    assert upload(client, "designer", "A06", "A06_Matte_Sunscreen_SPF_50.png").status_code == 201
    assert len(delivered) == 1 and len(delivered[0]) == 1
    outbox = client.get("/api/outbox").json()
    assert outbox[0]["channel"] == "ntfy"


def test_upload_rejects_a_file_that_is_not_an_image(client):  # noqa: F811
    r = client.post("/api/artworks", data={"code": "X1"}, files={"file": ("notes.txt", b"hello", "text/plain")},
                    headers=as_(client, "designer"))
    assert r.status_code == 400
    assert "not an image" in r.json()["detail"]
    assert client.get("/api/artworks").json() == []


def test_upload_rejects_an_empty_file(client):  # noqa: F811
    r = client.post("/api/artworks", data={"code": "X1"}, files={"file": ("a.png", b"", "image/png")},
                    headers=as_(client, "designer"))
    assert r.status_code == 400


def test_upload_rejects_a_file_over_the_size_limit(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 0)
    r = upload(client, "designer", "A06", "A06_Matte_Sunscreen_SPF_50.png")
    assert r.status_code == 413


def test_quick_check_rejects_a_file_that_is_not_an_image(client):  # noqa: F811
    r = client.post("/api/check", files={"file": ("notes.txt", b"hello", "text/plain")})
    assert r.status_code == 400


def test_create_artwork_validates_code_and_product(client):  # noqa: F811
    with open(upload.__globals__["ART"] / "A06_Matte_Sunscreen_SPF_50.png", "rb") as f:
        data = f.read()
    blank = client.post("/api/artworks", data={"code": "  "}, files={"file": ("a.png", data, "image/png")},
                        headers=as_(client, "designer"))
    unknown = client.post("/api/artworks", data={"code": "X2", "product_code": "P99"},
                          files={"file": ("a.png", data, "image/png")}, headers=as_(client, "designer"))
    assert blank.status_code == 400
    assert unknown.status_code == 400
