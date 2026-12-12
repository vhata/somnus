import { describe, expect, it } from "vitest";

import { BadRequest } from "../src/errors";
import { NOISE } from "../src/items";
import { buildPlan, profiles } from "../src/planner";
import { seeded } from "../src/rng";
import { defaultCatalog, DRONE_ZONE, type Source } from "../src/sources";
import { State } from "../src/state";
import { FakeArchive } from "./fake";

const BUZZES = profiles().map((p) => p.buzz);

it("wired runs all three stages", async () => {
  const catalog = defaultCatalog(new FakeArchive().archive());
  const plan = await buildPlan("wired", catalog, new State(), seeded(1));
  expect(plan.stages.map((s) => [s.name, s.minutes])).toEqual([
    ["burn", 15],
    ["settle", 20],
    ["drift", 25],
  ]);
  const [burn, settle, drift] = plan.stages;
  expect(new Set(burn!.queue.map((i) => i.source))).toEqual(new Set(["films", "cartoons"]));
  expect(burn!.queue.every((i) => i.kind === "video")).toBe(true);
  expect([burn!.dim, burn!.fade]).toEqual([false, false]);

  expect(settle!.queue.map((i) => i.source)).toEqual(["book", "radio", "builtin"]);
  expect([settle!.dim, settle!.fade]).toEqual([true, false]);

  expect(drift!.queue).toEqual([DRONE_ZONE, NOISE]);
  expect([drift!.dim, drift!.fade]).toEqual([true, true]);
});

it("nearly gone skips the screen", async () => {
  const catalog = defaultCatalog(new FakeArchive().archive());
  const plan = await buildPlan("nearly", catalog, new State(), seeded(1));
  expect(plan.stages.map((s) => s.name)).toEqual(["settle", "drift"]);
});

describe.each(BUZZES)("%s", (buzz) => {
  it("still gives a playable night offline", async () => {
    const fake = new FakeArchive();
    fake.down = true;
    const plan = await buildPlan(buzz, defaultCatalog(fake.archive()), new State(), seeded(1));
    // Nothing to watch, so no burn stage; the audio stages stand on noise.
    expect(plan.stages.map((s) => s.name)).toEqual(["settle", "drift"]);
    expect(plan.stages[0]!.queue).toEqual([NOISE]);
    expect(plan.stages[1]!.queue).toEqual([DRONE_ZONE, NOISE]);
  });

  it("ends every dimmed stage in noise, and the night in Drift", async () => {
    const catalog = defaultCatalog(new FakeArchive().archive());
    const plan = await buildPlan(buzz, catalog, new State(), seeded(1));
    expect(plan.stages.at(-1)!.name).toBe("drift");
    for (const stage of plan.stages) {
      if (stage.dim) expect(stage.queue.at(-1)).toEqual(NOISE);
    }
  });
});

it("a source that blows up costs only itself", async () => {
  const broken: Source = {
    items: async () => {
      throw new Error("boom");
    },
  };
  const catalog = { ...defaultCatalog(new FakeArchive().archive()), book: broken };
  const plan = await buildPlan("nearly", catalog, new State(), seeded(1));
  expect(plan.stages[0]!.queue.map((i) => i.source)).toEqual(["radio", "builtin"]);
});

it("the same seed gives the same plan", async () => {
  const fake = new FakeArchive();
  fake.collections.prelinger!.push(["popeye_shuteye_popeye", "Shuteye Popeye"]);
  const catalog = defaultCatalog(fake.archive());
  const plans = [];
  for (let i = 0; i < 3; i++) plans.push(await buildPlan("wired", catalog, new State(), seeded(7)));
  expect(plans[1]).toEqual(plans[0]);
  expect(plans[2]).toEqual(plans[0]);
});

it("an unknown buzz is a bad request", async () => {
  const catalog = defaultCatalog(new FakeArchive().archive());
  await expect(buildPlan("caffeinated", catalog, new State(), seeded(1))).rejects.toBeInstanceOf(
    BadRequest,
  );
});

it("profiles carry their total length", () => {
  expect(profiles()).toEqual([
    { buzz: "wired", label: "Wired", minutes: 60 },
    { buzz: "buzzy", label: "Buzzy", minutes: 45 },
    { buzz: "nearly", label: "Nearly gone", minutes: 30 },
  ]);
});
