// One user's history, held in memory for the length of a request: what has
// been played, what was rejected, and the audiobook in progress. Changes are
// recorded as operations for the store to write back.

/** The audiobook in progress. `index` is the chapter, counted from zero. */
export interface Serial {
  group: string;
  index: number;
  position_s: number;
}

export type Op =
  | { op: "seen"; id: string; at: number }
  | { op: "skip"; group: string; at: number }
  | { op: "serial"; serial: Serial | null };

export interface StateData {
  seen?: Record<string, number>;
  skipped?: Record<string, number>;
  serial?: Serial | null;
}

export class State {
  private readonly seen: Map<string, number>;
  private readonly skipped: Map<string, number>;
  private current: Serial | null;
  /** Every change made since this was loaded, in order. */
  readonly ops: Op[] = [];

  constructor(
    data: StateData = {},
    private readonly now: () => number = () => Date.now() / 1000,
  ) {
    this.seen = new Map(Object.entries(data.seen ?? {}));
    this.skipped = new Map(Object.entries(data.skipped ?? {}));
    this.current = data.serial ?? null;
  }

  /** When this was last started, in Unix seconds, or 0 if never. */
  seenAt(id: string): number {
    return this.seen.get(id) ?? 0;
  }

  markSeen(id: string): void {
    const at = this.now();
    this.seen.set(id, at);
    this.ops.push({ op: "seen", id, at });
  }

  isSkipped(group: string): boolean {
    return this.skipped.has(group);
  }

  /** Never offer this again. Drops the serial if it is the one skipped. */
  skip(group: string): void {
    const at = this.now();
    this.skipped.set(group, at);
    this.ops.push({ op: "skip", group, at });
    if (this.current?.group === group) {
      this.current = null;
      this.ops.push({ op: "serial", serial: null });
    }
  }

  get serial(): Serial | null {
    return this.current;
  }

  setSerial(group: string, index: number, position_s: number): void {
    this.current = { group, index, position_s: Math.max(0, position_s) };
    this.ops.push({ op: "serial", serial: this.current });
  }
}
