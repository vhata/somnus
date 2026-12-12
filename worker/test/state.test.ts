import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

import { State } from "../src/state";
import { Store } from "../src/store";

it("skipping the book in progress drops it", () => {
  const state = new State();
  state.setSerial("ia:book", 1, 10);
  state.skip("ia:something-else");
  expect(state.serial).not.toBeNull();
  state.skip("ia:book");
  expect(state.serial).toBeNull();
});

it("a position cannot go negative", () => {
  const state = new State();
  state.setSerial("ia:book", 0, -5);
  expect(state.serial).toEqual({ group: "ia:book", index: 0, position_s: 0 });
});

it("everything survives a round trip through D1", async () => {
  const store = new Store(env.DB);
  const state = await store.load("ann@example.com", () => 100);
  state.markSeen("ia:film");
  state.skip("ia:dull");
  state.setSerial("ia:book", 2, 345.5);
  await store.apply("ann@example.com", state.ops);

  const again = await store.load("ann@example.com");
  expect(again.seenAt("ia:film")).toBe(100);
  expect(again.seenAt("ia:other")).toBe(0);
  expect(again.isSkipped("ia:dull")).toBe(true);
  expect(again.isSkipped("ia:film")).toBe(false);
  expect(again.serial).toEqual({ group: "ia:book", index: 2, position_s: 345.5 });
  expect(again.ops).toEqual([]);
});

it("later writes replace earlier ones", async () => {
  const store = new Store(env.DB);
  let clock = 100;
  const first = await store.load("ann@example.com", () => clock);
  first.markSeen("ia:film");
  first.setSerial("ia:book", 0, 10);
  await store.apply("ann@example.com", first.ops);

  clock = 200;
  const second = await store.load("ann@example.com", () => clock);
  second.markSeen("ia:film");
  second.skip("ia:book"); // Also drops the bookmark.
  await store.apply("ann@example.com", second.ops);

  const third = await store.load("ann@example.com");
  expect(third.seenAt("ia:film")).toBe(200);
  expect(third.serial).toBeNull();
  expect(third.isSkipped("ia:book")).toBe(true);
});

it("users do not see each other's history", async () => {
  const store = new Store(env.DB);
  const ann = await store.load("ann@example.com");
  ann.markSeen("ia:film");
  ann.skip("ia:dull");
  ann.setSerial("ia:book", 1, 60);
  await store.apply("ann@example.com", ann.ops);

  const bob = await store.load("bob@example.com");
  expect(bob.seenAt("ia:film")).toBe(0);
  expect(bob.isSkipped("ia:dull")).toBe(false);
  expect(bob.serial).toBeNull();

  // Bob rejecting his own book must not touch Ann's bookmark.
  bob.setSerial("ia:bobs_book", 0, 5);
  bob.skip("ia:bobs_book");
  await store.apply("bob@example.com", bob.ops);
  const annAgain = await store.load("ann@example.com");
  expect(annAgain.serial).toEqual({ group: "ia:book", index: 1, position_s: 60 });
  expect(annAgain.isSkipped("ia:bobs_book")).toBe(false);
});
