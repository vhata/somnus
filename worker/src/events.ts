// What the page reports while playing, and what each report does to history.

import { BadRequest } from "./errors";
import type { State } from "./state";

const TYPES = ["started", "skipped", "progress", "finished"] as const;
const MAX_ID = 512;

export interface PlayEvent {
  type: (typeof TYPES)[number];
  id: string;
  group: string;
  /** The chapter number when the item is part of the audiobook, else null. */
  serial_index: number | null;
  position_s: number;
}

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value === "" || value.length > MAX_ID) {
    throw new BadRequest(`${key} must be a non-empty string`);
  }
  return value;
}

/**
 * Checks a report from the page. The Worker keeps no memory of the plans it
 * handed out, so the page says which group and chapter an item belongs to;
 * for a chapter the three must agree.
 */
export function parseEvent(body: Record<string, unknown>): PlayEvent {
  const type = body.type as PlayEvent["type"];
  if (!TYPES.includes(type)) throw new BadRequest(`unknown event type ${JSON.stringify(body.type)}`);
  const id = text(body, "id");
  const group = text(body, "group");
  const serial_index = body.serial_index ?? null;
  if (serial_index !== null && !(Number.isInteger(serial_index) && (serial_index as number) >= 0)) {
    throw new BadRequest("serial_index must be a whole number or null");
  }
  if (serial_index !== null && id !== `${group}#${serial_index}`) {
    throw new BadRequest("id does not match group and serial_index");
  }
  const position_s = body.position_s === undefined ? 0 : body.position_s;
  if (typeof position_s !== "number" || !Number.isFinite(position_s)) {
    throw new BadRequest("position_s must be a finite number");
  }
  return { type, id, group, serial_index: serial_index as number | null, position_s };
}

export function applyEvent(state: State, event: PlayEvent): void {
  if (event.type === "started") {
    state.markSeen(event.id);
  } else if (event.type === "skipped") {
    state.skip(event.group);
  } else if (event.serial_index !== null) {
    // A book rejected after this was queued must not come back.
    if (state.serial?.group !== event.group) return;
    // Reports can arrive out of order; never move the bookmark back a chapter.
    if (event.serial_index < state.serial.index) return;
    if (event.type === "progress") {
      state.setSerial(event.group, event.serial_index, event.position_s);
    } else {
      state.setSerial(event.group, event.serial_index + 1, 0);
    }
  }
}
