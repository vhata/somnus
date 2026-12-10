"""Turns "how awake are you" into a session: stages, lengths and queues."""

from __future__ import annotations

import logging
from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from itertools import zip_longest
from random import Random

from somnus.items import NOISE, Item
from somnus.sources import Source
from somnus.state import State

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class StageSpec:
    name: str
    label: str
    sources: tuple[str, ...]  # Keys into the catalog.
    dim: bool  # Black screen, audio only.
    fade: bool  # Volume falls across the whole stage.
    interleave: bool = False  # Alternate between sources instead of one then the next.


STAGES = {
    "burn": StageSpec("burn", "Burn off", ("films", "cartoons"), False, False, interleave=True),
    "settle": StageSpec("settle", "Settle", ("book", "radio"), True, False),
    "drift": StageSpec("drift", "Drift", ("ambient",), True, True),
}


@dataclass(frozen=True)
class Profile:
    buzz: str
    label: str
    stages: tuple[tuple[str, int], ...]  # (stage name, minutes)

    @property
    def minutes(self) -> int:
        return sum(minutes for _, minutes in self.stages)


PROFILES = {
    p.buzz: p
    for p in (
        Profile("wired", "Wired", (("burn", 15), ("settle", 20), ("drift", 25))),
        Profile("buzzy", "Buzzy", (("burn", 10), ("settle", 15), ("drift", 20))),
        Profile("nearly", "Nearly gone", (("settle", 10), ("drift", 20))),
    )
}


@dataclass(frozen=True)
class Stage:
    name: str
    label: str
    minutes: int
    dim: bool
    fade: bool
    queue: list[Item]


@dataclass(frozen=True)
class Plan:
    buzz: str
    stages: list[Stage]


def build_plan(buzz: str, catalog: Mapping[str, Source], state: State, rng: Random) -> Plan:
    """Plan tonight's session. Raises ValueError for an unknown `buzz`.

    Always returns a plan that can play: a source that fails contributes
    nothing, and every dimmed stage ends with locally generated noise.
    """
    profile = PROFILES.get(buzz)
    if profile is None:
        raise ValueError(f"unknown buzz level {buzz!r}")

    # Each job gets its own generator, seeded in a fixed order, so a seeded
    # plan is reproducible even though the sources run concurrently.
    jobs: list[tuple[Source, Random, float]] = []
    for name, minutes in profile.stages:
        spec = STAGES[name]
        present = [catalog[key] for key in spec.sources if key in catalog]
        for source in present:
            jobs.append((source, Random(rng.random()), minutes * 60 / len(present)))

    def run(job: tuple[Source, Random, float]) -> list[Item]:
        source, job_rng, budget_s = job
        try:
            return source.items(state, job_rng, budget_s)
        except Exception:
            # One broken source must not cost the user their night.
            log.exception("source %r failed", source)
            return []

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = iter(list(pool.map(run, jobs)))

    stages: list[Stage] = []
    for name, minutes in profile.stages:
        spec = STAGES[name]
        lists = [next(results) for key in spec.sources if key in catalog]
        if spec.interleave:
            queue = [item for group in zip_longest(*lists) for item in group if item is not None]
        else:
            queue = [item for items in lists for item in items]
        if spec.dim:
            queue.append(NOISE)
        if queue:
            stages.append(Stage(spec.name, spec.label, minutes, spec.dim, spec.fade, queue))
    return Plan(buzz, stages)
