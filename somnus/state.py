"""What Somnus remembers between nights: seen, rejected, and the book in progress."""

from __future__ import annotations

import json
import os
import threading
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class Serial:
    """The audiobook in progress. `index` is the chapter, counted from zero."""

    group: str
    index: int
    position_s: float


class State:
    """A small JSON file. Every change is written straight away.

    `path=None` keeps everything in memory. `persist=False` reads the file
    but never writes it, for looking at a plan without changing tonight.
    """

    def __init__(
        self,
        path: Path | None = None,
        now: Callable[[], float] = time.time,
        persist: bool = True,
    ) -> None:
        self._path = path
        self._persist = persist
        self._now = now
        self._lock = threading.RLock()
        self._seen: dict[str, float] = {}
        self._skipped: dict[str, float] = {}
        self._serial: Serial | None = None
        if path is not None:
            self._load(path)

    def _load(self, path: Path) -> None:
        try:
            data = json.loads(path.read_text())
            self._seen = {str(k): float(v) for k, v in data.get("seen", {}).items()}
            self._skipped = {str(k): float(v) for k, v in data.get("skipped", {}).items()}
            serial = data.get("serial")
            self._serial = Serial(**serial) if serial else None
        except FileNotFoundError:
            pass
        except (OSError, ValueError, TypeError, AttributeError):
            # A damaged file must not stop tonight's session. Keep it for inspection.
            self._seen, self._skipped, self._serial = {}, {}, None
            if self._persist:
                path.replace(path.with_suffix(".damaged"))

    def _save(self) -> None:
        if self._path is None or not self._persist:
            return
        data: dict[str, Any] = {
            "seen": self._seen,
            "skipped": self._skipped,
            "serial": asdict(self._serial) if self._serial else None,
        }
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, indent=1))
        os.replace(tmp, self._path)

    def seen_at(self, item_id: str) -> float:
        """When this was last started, or 0.0 if never."""
        with self._lock:
            return self._seen.get(item_id, 0.0)

    def mark_seen(self, item_id: str) -> None:
        with self._lock:
            self._seen[item_id] = self._now()
            self._save()

    def is_skipped(self, group: str) -> bool:
        with self._lock:
            return group in self._skipped

    def skip(self, group: str) -> None:
        """Never offer this again. Drops the serial if it is the one skipped."""
        with self._lock:
            self._skipped[group] = self._now()
            if self._serial and self._serial.group == group:
                self._serial = None
            self._save()

    @property
    def serial(self) -> Serial | None:
        with self._lock:
            return self._serial

    def set_serial(self, group: str, index: int, position_s: float) -> None:
        with self._lock:
            self._serial = Serial(group, index, max(0.0, position_s))
            self._save()
