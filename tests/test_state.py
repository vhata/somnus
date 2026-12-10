from __future__ import annotations

from pathlib import Path

from somnus.state import Serial, State


def test_everything_survives_a_restart(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    state = State(path, now=lambda: 100.0)
    state.mark_seen("ia:film")
    state.skip("ia:dull")
    state.set_serial("ia:book", 2, 345.5)

    again = State(path)
    assert again.seen_at("ia:film") == 100.0
    assert again.seen_at("ia:other") == 0.0
    assert again.is_skipped("ia:dull")
    assert not again.is_skipped("ia:film")
    assert again.serial == Serial("ia:book", 2, 345.5)


def test_skipping_the_book_in_progress_drops_it() -> None:
    state = State()
    state.set_serial("ia:book", 1, 10.0)
    state.skip("ia:something-else")
    assert state.serial is not None
    state.skip("ia:book")
    assert state.serial is None


def test_position_cannot_go_negative() -> None:
    state = State()
    state.set_serial("ia:book", 0, -5.0)
    assert state.serial == Serial("ia:book", 0, 0.0)


def test_a_damaged_file_is_set_aside_not_fatal(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    path.write_text("{not json")
    state = State(path)
    assert state.serial is None
    assert (tmp_path / "state.damaged").read_text() == "{not json"

    state.mark_seen("ia:film")
    assert State(path).seen_at("ia:film") > 0


def test_wrong_shapes_are_treated_as_damage(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    path.write_text('{"seen": [], "serial": {"nope": 1}}')
    assert State(path).serial is None


def test_a_read_only_view_never_writes(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    State(path).set_serial("ia:book", 1, 60.0)
    before = path.read_text()

    view = State(path, persist=False)
    view.skip("ia:book")
    view.mark_seen("ia:film")
    assert view.serial is None
    assert path.read_text() == before
