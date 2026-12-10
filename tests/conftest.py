"""A stand-in for the Internet Archive built from recorded responses."""

from __future__ import annotations

import json
import urllib.parse
from pathlib import Path
from typing import Any

import pytest

from somnus.archive import Archive, ArchiveError

FIXTURES = Path(__file__).parent / "fixtures"

# What each collection's search returns: (identifier, title).
COLLECTIONS = {
    "prelinger": [("Sleepfor1950", "Sleep for Health")],
    "classic_cartoons": [("popeye_shuteye_popeye", "Shuteye Popeye")],
    "librivoxaudio": [("adventures_holmes", "The Adventures of Sherlock Holmes")],
    "oldtimeradio": [("OTRR_Dragnet_Singles", "Dragnet - Single Episodes")],
}


def load_meta(identifier: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / f"meta_{identifier}.json").read_text())
    return data


class FakeFetch:
    """Answers Archive URLs from fixtures. Set `down` to simulate no network."""

    def __init__(self) -> None:
        self.down = False
        self.calls: list[str] = []
        self.collections = {k: list(v) for k, v in COLLECTIONS.items()}
        self.metadata = {
            identifier: load_meta(identifier)
            for docs in COLLECTIONS.values()
            for identifier, _ in docs
        }

    def __call__(self, url: str) -> Any:
        self.calls.append(url)
        if self.down:
            raise ArchiveError("network is down")
        parsed = urllib.parse.urlparse(url)
        if parsed.path.startswith("/metadata/"):
            identifier = urllib.parse.unquote(parsed.path.removeprefix("/metadata/"))
            return self.metadata.get(identifier, {})
        query = urllib.parse.parse_qs(parsed.query)["q"][0]
        for collection, docs in self.collections.items():
            if f"collection:{collection}" in query:
                return {"response": {"docs": [{"identifier": i, "title": t} for i, t in docs]}}
        return {"response": {"docs": []}}


@pytest.fixture
def fetch() -> FakeFetch:
    return FakeFetch()


@pytest.fixture
def archive(fetch: FakeFetch) -> Archive:
    return Archive(fetch=fetch)
