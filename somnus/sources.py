"""Where items come from. Each source fills part of one stage's queue."""

from __future__ import annotations

from dataclasses import dataclass
from random import Random
from typing import Protocol

from somnus.archive import (
    Archive,
    ArchiveError,
    as_text,
    audio_files,
    details_url,
    file_url,
    video_file,
)
from somnus.items import Item
from somnus.state import State

REWIND_S = 120.0  # Progress saved while asleep overshoots; start this far back.


class Source(Protocol):
    def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
        """Items to cover about `budget_s` of playing time.

        Returns an empty list, never raises, when the upstream is unavailable.
        """
        ...


def _candidates(
    archive: Archive, query: str, state: State, rng: Random, unwanted: tuple[str, ...] = ()
) -> list[dict[str, str]]:
    """Search results, shuffled, least recently seen first.

    Leaves out anything rejected, and any title containing an `unwanted` word.
    """
    docs = [
        d
        for d in archive.search(query)
        if not state.is_skipped(f"ia:{d['identifier']}")
        and not any(word in d["title"].lower() for word in unwanted)
    ]
    rng.shuffle(docs)
    docs.sort(key=lambda d: state.seen_at(f"ia:{d['identifier']}"))
    return docs


@dataclass(frozen=True)
class ArchiveVideos:
    """Short films from an Archive collection, one item each."""

    name: str
    archive: Archive
    query: str
    max_items: int = 3
    max_duration_s: float = 20 * 60

    def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
        out: list[Item] = []
        total = 0.0
        try:
            docs = _candidates(self.archive, self.query, state, rng)
            for doc in docs[: self.max_items * 3]:
                identifier = doc["identifier"]
                video = video_file(self.archive.metadata(identifier))
                if video is None or (video.duration_s or 0) > self.max_duration_s:
                    continue
                out.append(
                    Item(
                        id=f"ia:{identifier}",
                        group=f"ia:{identifier}",
                        title=doc["title"],
                        kind="video",
                        url=file_url(identifier, video.name),
                        source=self.name,
                        credit_url=details_url(identifier),
                        duration_s=video.duration_s,
                    )
                )
                total += video.duration_s or 0
                if len(out) >= self.max_items or total >= budget_s:
                    break
        except ArchiveError:
            pass
        return out


@dataclass(frozen=True)
class ArchiveEpisodes:
    """One episode from each of a few shows, so rejecting a show leaves the others."""

    name: str
    archive: Archive
    query: str
    max_items: int = 2
    unwanted: tuple[str, ...] = ()  # Lower-case words that rule a show out by title.

    def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
        out: list[Item] = []
        try:
            docs = _candidates(self.archive, self.query, state, rng, self.unwanted)
            for doc in docs[: self.max_items * 2]:
                identifier = doc["identifier"]
                episodes = audio_files(self.archive.metadata(identifier))
                if not episodes:
                    continue
                rng.shuffle(episodes)
                episode = min(episodes, key=lambda e: state.seen_at(f"ia:{identifier}/{e.name}"))
                out.append(
                    Item(
                        id=f"ia:{identifier}/{episode.name}",
                        group=f"ia:{identifier}",
                        title=f"{doc['title']}: {episode.title}",
                        kind="audio",
                        url=file_url(identifier, episode.name),
                        source=self.name,
                        credit_url=details_url(identifier),
                        duration_s=episode.duration_s,
                    )
                )
                if len(out) >= self.max_items:
                    break
        except ArchiveError:
            pass
        return out


@dataclass(frozen=True)
class ArchiveSerial:
    """One audiobook, continued night after night from `state.serial`."""

    name: str
    archive: Archive
    query: str
    max_items: int = 8

    def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
        try:
            for _ in range(3):  # The book in progress may turn out finished or empty.
                serial = state.serial
                if serial is None:
                    docs = _candidates(self.archive, self.query, state, rng)
                    if not docs:
                        return []
                    state.set_serial(f"ia:{docs[0]['identifier']}", 0, 0.0)
                    continue
                identifier = serial.group.removeprefix("ia:")
                meta = self.archive.metadata(identifier)
                chapters = audio_files(meta)
                if serial.index >= len(chapters):
                    state.skip(serial.group)
                    continue
                book = as_text(meta.get("metadata", {}).get("title"), identifier)
                out: list[Item] = []
                total = 0.0
                for index in range(serial.index, len(chapters)):
                    chapter = chapters[index]
                    resume = index == serial.index
                    start_s = max(0.0, serial.position_s - REWIND_S) if resume else 0.0
                    out.append(
                        Item(
                            id=f"{serial.group}#{index}",
                            group=serial.group,
                            title=f"{book}: {chapter.title}",
                            kind="audio",
                            url=file_url(identifier, chapter.name),
                            source=self.name,
                            credit_url=details_url(identifier),
                            duration_s=chapter.duration_s,
                            start_s=start_s,
                            serial_index=index,
                        )
                    )
                    # An unknown length is treated as long enough to fill the stage.
                    total += (chapter.duration_s or budget_s) - start_s
                    if len(out) >= self.max_items or total >= budget_s:
                        break
                return out
        except ArchiveError:
            pass
        return []


@dataclass(frozen=True)
class Fixed:
    """Items known in advance, such as a radio stream."""

    name: str
    choices: tuple[Item, ...]

    def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
        return [item for item in self.choices if not state.is_skipped(item.group)]


DRONE_ZONE = Item(
    id="soma:dronezone",
    group="soma:dronezone",
    title="SomaFM Drone Zone",
    kind="audio",
    url="https://ice4.somafm.com/dronezone-128-mp3",
    source="ambient",
    credit_url="https://somafm.com/dronezone/",
)


# Old radio had a lot of horror and suspense. Not at bedtime.
FRIGHTENING = (
    "horror",
    "suspense",
    "lights out",
    "inner sanctum",
    "quiet, please",
    "quiet please",
    "mysterious traveler",
    "weird circle",
    "witch's tale",
    "the shadow",
    "escape",
)


def default_catalog(archive: Archive) -> dict[str, Source]:
    return {
        "films": ArchiveVideos("films", archive, "collection:prelinger AND mediatype:movies"),
        "cartoons": ArchiveVideos(
            "cartoons", archive, "collection:classic_cartoons AND mediatype:movies"
        ),
        "book": ArchiveSerial("book", archive, "collection:librivoxaudio AND mediatype:audio"),
        "radio": ArchiveEpisodes(
            "radio",
            archive,
            "collection:oldtimeradio AND mediatype:audio",
            unwanted=FRIGHTENING,
        ),
        "ambient": Fixed("ambient", (DRONE_ZONE,)),
    }
