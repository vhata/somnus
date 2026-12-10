"""Internet Archive search and item metadata, with an on-disk cache.

No account or key is needed. Responses are cached so a session can be planned
quickly, and a stale cache entry is used when the network is down.
"""

from __future__ import annotations

import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

SEARCH_URL = "https://archive.org/advancedsearch.php"
USER_AGENT = "somnus/0.1 (personal wind-down player)"
WEEK_S = 7 * 24 * 3600

# In order of preference. Smaller encodes first: this is bedtime, not a cinema.
VIDEO_FORMATS = ("512Kb MPEG4", "h.264", "h.264 IA", "MPEG4", "HiRes MPEG4")
AUDIO_FORMATS = ("64Kbps MP3", "VBR MP3", "128Kbps MP3", "MP3")


class ArchiveError(Exception):
    """The Archive could not be reached or answered with something unusable."""


Fetch = Callable[[str], Any]


def http_get_json(url: str, timeout: float = 8.0) -> Any:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.load(response)
    except (OSError, ValueError) as exc:  # URLError and JSONDecodeError included
        raise ArchiveError(f"{url}: {exc}") from exc


@dataclass(frozen=True)
class MediaFile:
    name: str
    title: str
    duration_s: float | None


def parse_length(value: object) -> float | None:
    """Seconds from an Archive `length`, which is "644.28" or "65:06" or "1:05:06"."""
    if value is None:
        return None
    text = str(value).strip()
    try:
        total = 0.0
        for part in text.split(":"):
            total = total * 60 + float(part)
    except ValueError:
        return None
    return total


def as_text(value: object, default: str = "") -> str:
    """Archive fields are a string, or a list of strings when repeated."""
    if isinstance(value, list):
        value = value[0] if value else None
    return str(value) if value else default


def file_url(identifier: str, name: str) -> str:
    return (
        f"https://archive.org/download/{urllib.parse.quote(identifier)}/{urllib.parse.quote(name)}"
    )


def details_url(identifier: str) -> str:
    return f"https://archive.org/details/{urllib.parse.quote(identifier)}"


def _natural_key(name: str) -> list[tuple[int, int, str]]:
    return [(0, int(p), "") if p.isdigit() else (1, 0, p.lower()) for p in re.split(r"(\d+)", name)]


def _media_file(entry: dict[str, Any]) -> MediaFile:
    name = str(entry["name"])
    return MediaFile(name, as_text(entry.get("title"), name), parse_length(entry.get("length")))


def video_file(meta: dict[str, Any]) -> MediaFile | None:
    """The best browser-playable video in an item, or None."""
    files = [f for f in meta.get("files", []) if str(f.get("name", "")).lower().endswith(".mp4")]
    for fmt in VIDEO_FORMATS:
        for entry in files:
            if entry.get("format") == fmt:
                return _media_file(entry)
    return None


def audio_files(meta: dict[str, Any]) -> list[MediaFile]:
    """An item's audio tracks in playing order, in one format only."""
    files = [f for f in meta.get("files", []) if str(f.get("name", "")).lower().endswith(".mp3")]
    for fmt in AUDIO_FORMATS:
        chosen = [_media_file(f) for f in files if f.get("format") == fmt]
        if chosen:
            return sorted(chosen, key=lambda f: _natural_key(f.name))
    return []


class Archive:
    def __init__(
        self,
        cache_dir: Path | None = None,
        fetch: Fetch = http_get_json,
        ttl_s: float = WEEK_S,
        now: Callable[[], float] = time.time,
    ) -> None:
        self._cache_dir = cache_dir
        self._fetch = fetch
        self._ttl_s = ttl_s
        self._now = now

    def search(self, query: str, rows: int = 100) -> list[dict[str, str]]:
        """The most-downloaded items matching `query`, as identifier and title."""
        params = [
            ("q", query),
            ("fl[]", "identifier"),
            ("fl[]", "title"),
            ("rows", str(rows)),
            ("sort[]", "downloads desc"),
            ("output", "json"),
        ]
        data = self._get(f"{SEARCH_URL}?{urllib.parse.urlencode(params)}")
        try:
            docs = data["response"]["docs"]
            return [
                {
                    "identifier": str(doc["identifier"]),
                    "title": as_text(doc.get("title"), str(doc["identifier"])),
                }
                for doc in docs
            ]
        except (KeyError, TypeError) as exc:
            raise ArchiveError(f"unexpected search response for {query!r}") from exc

    def metadata(self, identifier: str) -> dict[str, Any]:
        data = self._get(f"https://archive.org/metadata/{urllib.parse.quote(identifier)}")
        if not isinstance(data, dict) or not isinstance(data.get("files"), list):
            raise ArchiveError(f"no files listed for {identifier!r}")
        return data

    def _get(self, url: str) -> Any:
        path = None
        if self._cache_dir is not None:
            path = self._cache_dir / f"{hashlib.sha256(url.encode()).hexdigest()[:32]}.json"
        cached = _read_json(path) if path else None
        if cached is not None and path and self._now() - path.stat().st_mtime < self._ttl_s:
            return cached
        try:
            data = self._fetch(url)
        except ArchiveError:
            if cached is not None:
                return cached
            raise
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data))
        return data


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return None
