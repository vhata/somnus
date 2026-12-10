from __future__ import annotations

from random import Random

from somnus.archive import Archive
from somnus.sources import (
    DRONE_ZONE,
    FRIGHTENING,
    REWIND_S,
    ArchiveEpisodes,
    ArchiveSerial,
    ArchiveVideos,
    Fixed,
)
from somnus.state import State
from tests.conftest import FakeFetch, load_meta

FILMS = "collection:prelinger AND mediatype:movies"
BOOKS = "collection:librivoxaudio AND mediatype:audio"
RADIO = "collection:oldtimeradio AND mediatype:audio"


def test_videos_become_items(archive: Archive) -> None:
    [item] = ArchiveVideos("films", archive, FILMS).items(State(), Random(1), 600)
    assert item.id == item.group == "ia:Sleepfor1950"
    assert item.kind == "video"
    assert item.url == "https://archive.org/download/Sleepfor1950/Sleepfor1950_512kb.mp4"
    assert item.credit_url == "https://archive.org/details/Sleepfor1950"
    assert item.title == "Sleep for Health"


def test_videos_leave_out_rejected_and_overlong(archive: Archive) -> None:
    state = State()
    state.skip("ia:Sleepfor1950")
    assert ArchiveVideos("films", archive, FILMS).items(state, Random(1), 600) == []

    short_only = ArchiveVideos("films", archive, FILMS, max_duration_s=300)
    assert short_only.items(State(), Random(1), 600) == []


def test_videos_offer_unseen_before_seen(archive: Archive, fetch: FakeFetch) -> None:
    fetch.collections["prelinger"].append(("popeye_shuteye_popeye", "Shuteye Popeye"))
    state = State()
    state.mark_seen("ia:Sleepfor1950")
    source = ArchiveVideos("films", archive, FILMS)
    for seed in range(5):
        items = source.items(state, Random(seed), 3600)
        assert [i.id for i in items] == ["ia:popeye_shuteye_popeye", "ia:Sleepfor1950"]


def test_videos_stop_once_the_budget_is_covered(archive: Archive, fetch: FakeFetch) -> None:
    fetch.collections["prelinger"].append(("popeye_shuteye_popeye", "Shuteye Popeye"))
    assert len(ArchiveVideos("films", archive, FILMS).items(State(), Random(1), 60)) == 1


def test_a_new_book_starts_at_the_beginning_and_is_remembered(archive: Archive) -> None:
    state = State()
    items = ArchiveSerial("book", archive, BOOKS).items(state, Random(1), 900)
    # The first chapter is over an hour, so one covers a fifteen-minute stage.
    assert [i.id for i in items] == ["ia:adventures_holmes#0"]
    assert items[0].group == "ia:adventures_holmes"
    assert items[0].serial_index == 0
    assert items[0].start_s == 0.0
    assert items[0].title == "The Adventures of Sherlock Holmes: 01 - A Scandal in Bohemia"
    assert state.serial is not None and state.serial.group == "ia:adventures_holmes"


def test_a_book_resumes_a_little_before_where_it_stopped(archive: Archive) -> None:
    state = State()
    state.set_serial("ia:adventures_holmes", 1, 3500.0)
    items = ArchiveSerial("book", archive, BOOKS).items(state, Random(1), 900)
    # Under a minute is left of chapter two, so chapter three follows.
    assert [i.serial_index for i in items] == [1, 2]
    assert items[0].start_s == 3500.0 - REWIND_S
    assert items[1].start_s == 0.0


def test_a_finished_book_is_retired_and_another_chosen(archive: Archive, fetch: FakeFetch) -> None:
    fetch.collections["librivoxaudio"].append(("second_book", "Second Book"))
    fetch.metadata["second_book"] = load_meta("adventures_holmes")
    state = State()
    state.set_serial("ia:adventures_holmes", 3, 0.0)  # Past the last chapter.

    items = ArchiveSerial("book", archive, BOOKS).items(state, Random(1), 900)
    assert items[0].id == "ia:second_book#0"
    assert state.is_skipped("ia:adventures_holmes")


def test_no_books_left_gives_nothing(archive: Archive) -> None:
    state = State()
    state.skip("ia:adventures_holmes")
    assert ArchiveSerial("book", archive, BOOKS).items(state, Random(1), 900) == []


def test_radio_offers_the_least_recently_heard_episode(archive: Archive) -> None:
    source = ArchiveEpisodes("radio", archive, RADIO)
    state = State()
    heard = set()
    for seed in range(5):
        [item] = source.items(state, Random(seed), 900)
        assert item.group == "ia:OTRR_Dragnet_Singles"
        assert item.id not in heard
        heard.add(item.id)
        state.mark_seen(item.id)
    assert len(heard) == 5  # The fixture has five episodes.


def test_archive_sources_give_nothing_when_offline(archive: Archive, fetch: FakeFetch) -> None:
    fetch.down = True
    state = State()
    assert ArchiveVideos("films", archive, FILMS).items(state, Random(1), 600) == []
    assert ArchiveSerial("book", archive, BOOKS).items(state, Random(1), 600) == []
    assert ArchiveEpisodes("radio", archive, RADIO).items(state, Random(1), 600) == []


def test_fixed_source_respects_rejection() -> None:
    source = Fixed("ambient", (DRONE_ZONE,))
    state = State()
    assert source.items(state, Random(1), 600) == [DRONE_ZONE]
    state.skip(DRONE_ZONE.group)
    assert source.items(state, Random(1), 600) == []


def test_radio_leaves_out_frightening_shows(archive: Archive, fetch: FakeFetch) -> None:
    fetch.collections["oldtimeradio"] = [("lights_out", "Lights Out (Old Time Radio)")]
    fetch.metadata["lights_out"] = load_meta("OTRR_Dragnet_Singles")
    state = State()
    assert ArchiveEpisodes("radio", archive, RADIO).items(state, Random(1), 900) != []
    careful = ArchiveEpisodes("radio", archive, RADIO, unwanted=FRIGHTENING)
    assert careful.items(state, Random(1), 900) == []
