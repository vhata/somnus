import { expect, it } from "vitest";

import { BadRequest } from "../src/errors";
import { applyEvent, parseEvent, type PlayEvent } from "../src/events";
import { State } from "../src/state";

const BOOK = "ia:adventures_holmes";
const chapter = (type: PlayEvent["type"], index: number, position_s = 0): PlayEvent => ({
  type,
  id: `${BOOK}#${index}`,
  group: BOOK,
  serial_index: index,
  position_s,
});
const film = (type: PlayEvent["type"], position_s = 0): PlayEvent => ({
  type,
  id: "ia:Sleepfor1950",
  group: "ia:Sleepfor1950",
  serial_index: null,
  position_s,
});

it("started marks an item seen", () => {
  const state = new State({}, () => 50);
  applyEvent(state, film("started"));
  expect(state.seenAt("ia:Sleepfor1950")).toBe(50);
});

it("progress and finish move the bookmark", () => {
  const state = new State({ serial: { group: BOOK, index: 0, position_s: 0 } });
  applyEvent(state, chapter("progress", 0, 432));
  expect(state.serial).toEqual({ group: BOOK, index: 0, position_s: 432 });
  applyEvent(state, chapter("finished", 0, 3906));
  expect(state.serial).toEqual({ group: BOOK, index: 1, position_s: 0 });
});

it("progress on something that is not a book changes nothing", () => {
  const state = new State({ serial: { group: BOOK, index: 1, position_s: 7 } });
  applyEvent(state, film("progress", 99));
  applyEvent(state, film("finished", 644));
  expect(state.serial).toEqual({ group: BOOK, index: 1, position_s: 7 });
  expect(state.ops).toEqual([]);
});

it("skipping a chapter rejects the book for good", () => {
  const state = new State({ serial: { group: BOOK, index: 0, position_s: 0 } });
  applyEvent(state, chapter("skipped", 0, 12));
  expect(state.isSkipped(BOOK)).toBe(true);
  expect(state.serial).toBeNull();
  // A late progress report from the same page must not bring it back.
  applyEvent(state, chapter("progress", 0, 20));
  expect(state.serial).toBeNull();
});

it("a late report for an earlier chapter does not move the bookmark back", () => {
  const state = new State({ serial: { group: BOOK, index: 0, position_s: 0 } });
  applyEvent(state, chapter("finished", 0, 3906));
  applyEvent(state, chapter("progress", 0, 3900)); // Sent before, arrived after.
  expect(state.serial).toEqual({ group: BOOK, index: 1, position_s: 0 });
});

it("a report about some other book does not move the bookmark", () => {
  const state = new State({ serial: { group: "ia:other_book", index: 4, position_s: 1 } });
  applyEvent(state, chapter("finished", 0));
  expect(state.serial).toEqual({ group: "ia:other_book", index: 4, position_s: 1 });
});

it("parseEvent accepts what the page sends", () => {
  expect(
    parseEvent({ type: "progress", id: `${BOOK}#2`, group: BOOK, serial_index: 2, position_s: 61.5 }),
  ).toEqual(chapter("progress", 2, 61.5));
  expect(parseEvent({ type: "started", id: "ia:x", group: "ia:x", serial_index: null })).toEqual({
    type: "started",
    id: "ia:x",
    group: "ia:x",
    serial_index: null,
    position_s: 0,
  });
});

it.each([
  [{ type: "exploded", id: "a", group: "a" }, "unknown event type"],
  [{ type: "started", group: "a" }, "id must be"],
  [{ type: "started", id: "a" }, "group must be"],
  [{ type: "started", id: "a".repeat(600), group: "a" }, "id must be"],
  [{ type: "progress", id: "a#1", group: "a", serial_index: 1.5 }, "serial_index"],
  [{ type: "progress", id: "a#1", group: "a", serial_index: -1 }, "serial_index"],
  [{ type: "progress", id: "a#2", group: "a", serial_index: 1 }, "does not match"],
  [{ type: "progress", id: "a#1", group: "a", serial_index: 1, position_s: "soon" }, "position_s"],
  [{ type: "progress", id: "a#1", group: "a", serial_index: 1, position_s: null }, "position_s"],
  [{ type: "progress", id: "a#1", group: "a", serial_index: 1 }, undefined],
])("parseEvent refuses or accepts %j", (body, message) => {
  if (message === undefined) {
    expect(parseEvent(body).position_s).toBe(0);
  } else {
    expect(() => parseEvent(body)).toThrow(BadRequest);
    expect(() => parseEvent(body)).toThrow(message);
  }
});
