from __future__ import annotations

from pathlib import Path

import pytest

from somnus.archive import (
    Archive,
    ArchiveError,
    as_text,
    audio_files,
    file_url,
    parse_length,
    video_file,
)
from tests.conftest import FakeFetch, load_meta


@pytest.mark.parametrize(
    ("value", "seconds"),
    [
        ("644.28", 644.28),
        ("10:43", 643.0),
        ("1:05:06", 3906.0),
        (382, 382.0),
        (None, None),
        ("", None),
        ("n/a", None),
    ],
)
def test_parse_length(value: object, seconds: float | None) -> None:
    assert parse_length(value) == seconds


def test_as_text_takes_first_of_a_list() -> None:
    assert as_text(["One", "Two"]) == "One"
    assert as_text(None, "fallback") == "fallback"
    assert as_text([], "fallback") == "fallback"


def test_video_file_prefers_the_small_mp4() -> None:
    video = video_file(load_meta("Sleepfor1950"))
    assert video is not None
    assert video.name == "Sleepfor1950_512kb.mp4"
    assert video.duration_s == pytest.approx(644.27)


def test_video_file_is_none_without_an_mp4() -> None:
    assert video_file({"files": [{"name": "film.mpeg", "format": "MPEG2"}]}) is None
    assert video_file({}) is None


def test_audio_files_use_one_format_in_playing_order() -> None:
    chapters = audio_files(load_meta("adventures_holmes"))
    # The fixture lists both encodes of each chapter, in reverse order.
    assert [c.name for c in chapters] == [
        "adventureholmes_01_doyle_64kb.mp3",
        "adventureholmes_02_doyle_64kb.mp3",
        "adventureholmes_03_doyle_64kb.mp3",
    ]
    assert chapters[0].title == "01 - A Scandal in Bohemia"
    assert chapters[0].duration_s == 65 * 60 + 6


def test_audio_files_sort_numbers_numerically() -> None:
    meta = {
        "files": [{"name": f"part{n}.mp3", "format": "VBR MP3"} for n in (10, 2, 1)],
    }
    assert [f.name for f in audio_files(meta)] == ["part1.mp3", "part2.mp3", "part10.mp3"]


def test_file_url_escapes_awkward_names() -> None:
    assert file_url("some_id", "a b#1.mp3") == "https://archive.org/download/some_id/a%20b%231.mp3"


def test_search_returns_identifier_and_title(archive: Archive, fetch: FakeFetch) -> None:
    assert archive.search("collection:prelinger AND mediatype:movies") == [
        {"identifier": "Sleepfor1950", "title": "Sleep for Health"}
    ]
    assert "sort%5B%5D=downloads+desc" in fetch.calls[0]


def test_unusable_responses_raise(fetch: FakeFetch) -> None:
    archive = Archive(fetch=lambda url: {"unexpected": True})
    with pytest.raises(ArchiveError):
        archive.search("anything")
    with pytest.raises(ArchiveError):
        archive.metadata("anything")


def test_cache_avoids_a_second_fetch(tmp_path: Path, fetch: FakeFetch) -> None:
    archive = Archive(cache_dir=tmp_path, fetch=fetch)
    first = archive.metadata("Sleepfor1950")
    assert archive.metadata("Sleepfor1950") == first
    assert len(fetch.calls) == 1


def test_expired_cache_is_refreshed_but_used_when_offline(tmp_path: Path, fetch: FakeFetch) -> None:
    clock = [1_000_000_000.0]
    archive = Archive(cache_dir=tmp_path, fetch=fetch, ttl_s=60, now=lambda: clock[0])
    first = archive.metadata("Sleepfor1950")
    clock[0] = 4_000_000_000.0  # Long after the entry was written.

    archive.metadata("Sleepfor1950")
    assert len(fetch.calls) == 2

    fetch.down = True
    assert archive.metadata("Sleepfor1950") == first


def test_offline_without_a_cache_raises(tmp_path: Path, fetch: FakeFetch) -> None:
    fetch.down = True
    with pytest.raises(ArchiveError):
        Archive(cache_dir=tmp_path, fetch=fetch).search("collection:prelinger")
