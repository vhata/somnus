from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from collections.abc import Iterator
from random import Random
from typing import Any

import pytest

from somnus.archive import Archive
from somnus.server import App, make_server, parse_range
from somnus.sources import default_catalog
from somnus.state import Serial, State

BOOK = "ia:adventures_holmes"


@pytest.fixture
def state() -> State:
    return State()


@pytest.fixture
def app(archive: Archive, state: State) -> App:
    return App(default_catalog(archive), state, Random(1))


def test_start_returns_the_plan_as_plain_data(app: App) -> None:
    plan = app.start("buzzy")
    assert [s["name"] for s in plan["stages"]] == ["burn", "settle", "drift"]
    first = plan["stages"][0]["queue"][0]
    assert {"id", "group", "title", "kind", "url", "start_s", "loop", "serial_index"} <= set(first)
    json.dumps(plan)  # Must be serialisable as it stands.


def test_started_marks_an_item_seen(app: App, state: State) -> None:
    app.start("buzzy")
    app.event("started", "ia:Sleepfor1950")
    assert state.seen_at("ia:Sleepfor1950") > 0


def test_progress_and_finish_move_the_bookmark(app: App, state: State) -> None:
    app.start("nearly")
    app.event("progress", f"{BOOK}#0", 432.0)
    assert state.serial == Serial(BOOK, 0, 432.0)
    app.event("finished", f"{BOOK}#0", 3906.0)
    assert state.serial == Serial(BOOK, 1, 0.0)


def test_a_late_report_does_not_move_the_bookmark_back(app: App, state: State) -> None:
    app.start("nearly")
    app.event("finished", f"{BOOK}#0", 3906.0)
    app.event("progress", f"{BOOK}#0", 3900.0)  # Sent before, arrived after.
    assert state.serial == Serial(BOOK, 1, 0.0)


def test_progress_on_something_that_is_not_a_book_changes_nothing(app: App, state: State) -> None:
    app.start("buzzy")
    before = state.serial
    app.event("progress", "ia:Sleepfor1950", 99.0)
    app.event("finished", "ia:Sleepfor1950", 644.0)
    assert state.serial == before


def test_skipping_a_chapter_rejects_the_book_for_good(app: App, state: State) -> None:
    app.start("nearly")
    app.event("skipped", f"{BOOK}#0", 12.0)
    assert state.is_skipped(BOOK)
    assert state.serial is None
    # A late progress report from the same page must not bring it back.
    app.event("progress", f"{BOOK}#0", 20.0)
    assert state.serial is None

    again = app.start("nearly")
    assert all(i["group"] != BOOK for i in again["stages"][0]["queue"])


def test_bad_events_are_refused(app: App) -> None:
    app.start("nearly")
    with pytest.raises(ValueError, match="unknown event type"):
        app.event("exploded", f"{BOOK}#0")
    with pytest.raises(ValueError, match="finite"):
        app.event("progress", f"{BOOK}#0", float("nan"))
    with pytest.raises(KeyError):
        app.event("started", "ia:not-in-this-plan")


@pytest.mark.parametrize(
    ("header", "span"),
    [
        (None, None),
        ("bytes=0-1", (0, 1)),
        ("bytes=10-", (10, 99)),
        ("bytes=-10", (90, 99)),
        ("bytes=50-500", (50, 99)),
        ("bytes=-500", (0, 99)),
        ("bytes=100-", None),
        ("bytes=5-2", None),
        ("bytes=0-1,5-6", None),
        ("bytes=abc-", None),
        ("bytes=7", None),
        ("items=0-1", None),
    ],
)
def test_parse_range(header: str | None, span: tuple[int, int] | None) -> None:
    assert parse_range(header, 100) == span


@pytest.fixture
def base(app: App) -> Iterator[str]:
    server = make_server(app, "127.0.0.1", 0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_address[1]}"
    server.shutdown()
    server.server_close()


def request(
    url: str, body: Any = None, headers: dict[str, str] | None = None
) -> tuple[int, dict[str, str], bytes]:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            return response.status, dict(response.headers), response.read()
    except urllib.error.HTTPError as err:
        return err.code, dict(err.headers), err.read()


JSON = {"Content-Type": "application/json"}


def test_http_serves_the_page_and_its_files(base: str) -> None:
    status, headers, body = request(f"{base}/")
    assert status == 200 and headers["Content-Type"].startswith("text/html")
    assert b'src="/app.js"' in body
    assert request(f"{base}/app.js")[0] == 200
    assert request(f"{base}/style.css")[0] == 200
    assert request(f"{base}/?buzz=buzzy")[0] == 200
    assert request(f"{base}/../pyproject.toml")[0] == 404


def test_http_session_and_events(base: str, state: State) -> None:
    status, _, body = request(f"{base}/api/profiles")
    assert status == 200
    assert [p["buzz"] for p in json.loads(body)] == ["wired", "buzzy", "nearly"]

    status, _, body = request(f"{base}/api/session", {"buzz": "nearly"}, JSON)
    assert status == 200
    assert json.loads(body)["stages"][0]["name"] == "settle"

    # The page also sends group and serial_index, which only the Worker needs.
    event = {
        "type": "progress",
        "id": f"{BOOK}#0",
        "group": BOOK,
        "serial_index": 0,
        "position_s": 61.5,
    }
    assert request(f"{base}/api/event", event, JSON)[0] == 200
    assert state.serial == Serial(BOOK, 0, 61.5)


def test_http_refuses_what_it_should(base: str) -> None:
    assert request(f"{base}/api/session", {"buzz": "nope"}, JSON)[0] == 400
    assert request(f"{base}/api/session", ["buzzy"], JSON)[0] == 400
    assert request(f"{base}/api/session", {"buzz": "buzzy"})[0] == 415  # A form post.
    assert request(f"{base}/api/nothing", {"a": 1}, JSON)[0] == 404
    stale = {"type": "started", "id": "ia:from-before-a-restart"}
    assert request(f"{base}/api/event", stale, JSON)[0] == 409
    bad = {"type": "progress", "id": "x", "position_s": "soon"}
    assert request(f"{base}/api/event", bad, JSON)[0] == 400


def test_http_noise_supports_range(base: str) -> None:
    status, headers, body = request(f"{base}/noise.wav", headers={"Range": "bytes=0-3"})
    assert status == 206
    assert body == b"RIFF"
    assert headers["Content-Range"].startswith("bytes 0-3/")

    status, headers, body = request(f"{base}/noise.wav")
    assert status == 200 and headers["Accept-Ranges"] == "bytes"
    assert len(body) == int(headers["Content-Length"]) > 1_000_000
