"""The local HTTP server: serves the page, plans sessions, records what happened."""

from __future__ import annotations

import json
import logging
import math
import threading
from collections.abc import Mapping
from dataclasses import asdict
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib import resources
from random import Random
from typing import Any

from somnus.items import Item
from somnus.noise import brown_noise_wav
from somnus.planner import PROFILES, build_plan
from somnus.sources import Source
from somnus.state import State

log = logging.getLogger(__name__)

STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
}
EVENT_TYPES = ("started", "skipped", "progress", "finished")
MAX_BODY = 64 * 1024


class App:
    """Everything the routes do, without the HTTP."""

    def __init__(
        self, catalog: Mapping[str, Source], state: State, rng: Random | None = None
    ) -> None:
        self._catalog = catalog
        self._state = state
        self._rng = rng or Random()
        self._lock = threading.Lock()
        self._items: dict[str, Item] = {}

    def profiles(self) -> list[dict[str, Any]]:
        return [{"buzz": p.buzz, "label": p.label, "minutes": p.minutes} for p in PROFILES.values()]

    def start(self, buzz: str) -> dict[str, Any]:
        """Plan a session. Raises ValueError for an unknown `buzz`."""
        with self._lock:
            plan = build_plan(buzz, self._catalog, self._state, self._rng)
            self._items = {item.id: item for stage in plan.stages for item in stage.queue}
            return asdict(plan)

    def event(self, kind: str, item_id: str, position_s: float = 0.0) -> None:
        """Record what the page reports about an item from the current plan.

        Raises ValueError for an unknown event type, and KeyError for an item
        that is not in the current plan (a page left open across a restart).
        """
        if kind not in EVENT_TYPES:
            raise ValueError(f"unknown event type {kind!r}")
        if not math.isfinite(position_s):
            raise ValueError("position_s must be a finite number")
        with self._lock:
            item = self._items[item_id]
            state = self._state
            if kind == "started":
                state.mark_seen(item.id)
            elif kind == "skipped":
                state.skip(item.group)
            elif item.serial_index is not None:
                serial = state.serial
                if serial is None or serial.group != item.group:
                    return  # The book was rejected after this was queued.
                if item.serial_index < serial.index:
                    return  # A late report; never move the bookmark back a chapter.
                if kind == "progress":
                    state.set_serial(item.group, item.serial_index, position_s)
                else:
                    state.set_serial(item.group, item.serial_index + 1, 0.0)


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    """The inclusive byte span a `Range` header asks for, or None to send it all.

    Browsers, Safari above all, will not play media from a server that ignores
    Range. Only the single-range forms they send are understood.
    """
    if not header or not header.startswith("bytes=") or "," in header:
        return None
    first, sep, last = header.removeprefix("bytes=").strip().partition("-")
    if not sep:
        return None
    try:
        if not first:  # "-500": the final 500 bytes.
            start, end = max(0, size - int(last)), size - 1
        else:
            start = int(first)
            end = min(int(last), size - 1) if last else size - 1
    except ValueError:
        return None
    if start < 0 or start > end or start >= size:
        return None
    return start, end


class Handler(BaseHTTPRequestHandler):
    app: App  # Set on the subclass made by `make_server`.
    server_version = "somnus"

    def log_message(self, format: str, *args: Any) -> None:
        log.debug("%s %s", self.address_string(), format % args)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path in STATIC:
            name, content_type = STATIC[path]
            body = resources.files("somnus").joinpath("static", name).read_bytes()
            self._send(HTTPStatus.OK, body, content_type)
        elif path == "/noise.wav":
            self._send_ranged(brown_noise_wav(), "audio/wav")
        elif path == "/api/profiles":
            self._send_json(HTTPStatus.OK, self.app.profiles())
        else:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

    def do_POST(self) -> None:
        # Requiring JSON keeps other sites' forms from posting here.
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            self._send_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {"error": "send JSON"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                raise ValueError("missing or oversized body")
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError("body must be a JSON object")
            if self.path == "/api/session":
                self._send_json(HTTPStatus.OK, self.app.start(str(body.get("buzz"))))
            elif self.path == "/api/event":
                self.app.event(
                    str(body.get("type")), str(body.get("id")), float(body.get("position_s", 0))
                )
                self._send_json(HTTPStatus.OK, {"ok": True})
            else:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
        except KeyError:
            self._send_json(HTTPStatus.CONFLICT, {"error": "item is not in the current plan"})
        except (ValueError, TypeError) as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

    def _send(
        self,
        status: HTTPStatus,
        body: bytes,
        content_type: str,
        extra: Mapping[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status: HTTPStatus, payload: Any) -> None:
        self._send(status, json.dumps(payload).encode(), "application/json")

    def _send_ranged(self, body: bytes, content_type: str) -> None:
        span = parse_range(self.headers.get("Range"), len(body))
        if span is None:
            self._send(HTTPStatus.OK, body, content_type, {"Accept-Ranges": "bytes"})
            return
        start, end = span
        headers = {"Accept-Ranges": "bytes", "Content-Range": f"bytes {start}-{end}/{len(body)}"}
        self._send(HTTPStatus.PARTIAL_CONTENT, body[start : end + 1], content_type, headers)


def make_server(app: App, host: str, port: int) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"app": app})
    return ThreadingHTTPServer((host, port), handler)
