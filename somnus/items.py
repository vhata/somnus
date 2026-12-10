"""The unit of playback, as sent to the page."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Item:
    """One thing the page can play.

    `group` is what "Not this" rejects: for a film it is the film, for an
    audiobook chapter it is the whole book.
    """

    id: str
    group: str
    title: str
    kind: str  # "video" or "audio"
    url: str
    source: str
    credit_url: str = ""
    duration_s: float | None = None
    start_s: float = 0.0
    loop: bool = False
    serial_index: int | None = None


NOISE = Item(
    id="builtin:brown-noise",
    group="builtin:brown-noise",
    title="Brown noise",
    kind="audio",
    url="/noise.wav",
    source="builtin",
    loop=True,
)
