from __future__ import annotations

from random import Random

import pytest

from somnus.archive import Archive
from somnus.items import NOISE, Item
from somnus.planner import PROFILES, build_plan
from somnus.sources import DRONE_ZONE, default_catalog
from somnus.state import State
from tests.conftest import FakeFetch


def test_wired_runs_all_three_stages(archive: Archive) -> None:
    plan = build_plan("wired", default_catalog(archive), State(), Random(1))
    assert [(s.name, s.minutes) for s in plan.stages] == [
        ("burn", 15),
        ("settle", 20),
        ("drift", 25),
    ]
    burn, settle, drift = plan.stages
    assert {i.source for i in burn.queue} == {"films", "cartoons"}
    assert all(i.kind == "video" for i in burn.queue)
    assert not burn.dim and not burn.fade

    assert [i.source for i in settle.queue] == ["book", "radio", "builtin"]
    assert settle.dim and not settle.fade

    assert drift.queue == [DRONE_ZONE, NOISE]
    assert drift.dim and drift.fade


def test_nearly_gone_skips_the_screen(archive: Archive) -> None:
    plan = build_plan("nearly", default_catalog(archive), State(), Random(1))
    assert [s.name for s in plan.stages] == ["settle", "drift"]


@pytest.mark.parametrize("buzz", sorted(PROFILES))
def test_offline_still_gives_a_playable_night(
    buzz: str, archive: Archive, fetch: FakeFetch
) -> None:
    fetch.down = True
    plan = build_plan(buzz, default_catalog(archive), State(), Random(1))
    # Nothing to watch, so no burn stage; the audio stages stand on noise.
    assert [s.name for s in plan.stages] == ["settle", "drift"]
    assert plan.stages[0].queue == [NOISE]
    assert plan.stages[1].queue == [DRONE_ZONE, NOISE]


@pytest.mark.parametrize("buzz", sorted(PROFILES))
def test_every_dimmed_stage_ends_in_noise(buzz: str, archive: Archive) -> None:
    plan = build_plan(buzz, default_catalog(archive), State(), Random(1))
    assert plan.stages[-1].name == "drift"
    for stage in plan.stages:
        if stage.dim:
            assert stage.queue[-1] == NOISE


def test_a_source_that_blows_up_costs_only_itself(archive: Archive) -> None:
    class Broken:
        def items(self, state: State, rng: Random, budget_s: float) -> list[Item]:
            raise RuntimeError("boom")

    catalog = {**default_catalog(archive), "book": Broken()}
    plan = build_plan("nearly", catalog, State(), Random(1))
    assert [i.source for i in plan.stages[0].queue] == ["radio", "builtin"]


def test_the_same_seed_gives_the_same_plan(archive: Archive, fetch: FakeFetch) -> None:
    fetch.collections["prelinger"].append(("popeye_shuteye_popeye", "Shuteye Popeye"))
    catalog = default_catalog(archive)
    plans = [build_plan("wired", catalog, State(), Random(7)) for _ in range(3)]
    assert plans[0] == plans[1] == plans[2]


def test_unknown_buzz_is_an_error(archive: Archive) -> None:
    with pytest.raises(ValueError, match="unknown buzz"):
        build_plan("caffeinated", default_catalog(archive), State(), Random(1))


def test_profile_lengths() -> None:
    assert {p.buzz: p.minutes for p in PROFILES.values()} == {
        "wired": 60,
        "buzzy": 45,
        "nearly": 30,
    }
