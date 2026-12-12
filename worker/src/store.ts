// State in D1, one set of rows per user. Reads a user's whole history in one
// round trip and writes back only what changed.

import { type Op, State, type StateData } from "./state";

export class Store {
  constructor(private readonly db: D1Database) {}

  async load(user: string, now?: () => number): Promise<State> {
    const [seen, skipped, serial] = await this.db.batch<Record<string, unknown>>([
      this.db.prepare("SELECT item_id, at FROM seen WHERE user_id = ?").bind(user),
      this.db.prepare("SELECT grp, at FROM skipped WHERE user_id = ?").bind(user),
      this.db.prepare("SELECT grp, idx, position_s FROM serial WHERE user_id = ?").bind(user),
    ]);
    const data: StateData = { seen: {}, skipped: {}, serial: null };
    for (const row of seen?.results ?? []) data.seen![String(row.item_id)] = Number(row.at);
    for (const row of skipped?.results ?? []) data.skipped![String(row.grp)] = Number(row.at);
    const row = serial?.results?.[0];
    if (row) {
      data.serial = {
        group: String(row.grp),
        index: Number(row.idx),
        position_s: Number(row.position_s),
      };
    }
    return new State(data, now);
  }

  /** Writes a state's recorded changes, in order, as one transaction. */
  async apply(user: string, ops: readonly Op[]): Promise<void> {
    if (ops.length === 0) return;
    const statements = ops.map((op) => {
      switch (op.op) {
        case "seen":
          return this.db
            .prepare(
              "INSERT INTO seen (user_id, item_id, at) VALUES (?, ?, ?) " +
                "ON CONFLICT (user_id, item_id) DO UPDATE SET at = excluded.at",
            )
            .bind(user, op.id, op.at);
        case "skip":
          return this.db
            .prepare(
              "INSERT INTO skipped (user_id, grp, at) VALUES (?, ?, ?) " +
                "ON CONFLICT (user_id, grp) DO UPDATE SET at = excluded.at",
            )
            .bind(user, op.group, op.at);
        case "serial":
          if (op.serial === null) {
            return this.db.prepare("DELETE FROM serial WHERE user_id = ?").bind(user);
          }
          return this.db
            .prepare(
              "INSERT INTO serial (user_id, grp, idx, position_s) VALUES (?, ?, ?, ?) " +
                "ON CONFLICT (user_id) DO UPDATE SET grp = excluded.grp, idx = excluded.idx, " +
                "position_s = excluded.position_s",
            )
            .bind(user, op.serial.group, op.serial.index, op.serial.position_s);
      }
    });
    await this.db.batch(statements);
  }
}
