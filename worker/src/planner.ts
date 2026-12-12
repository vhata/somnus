// Turns "how awake are you" into a session: stages, lengths and queues.
// A port of somnus/planner.py.

import { BadRequest } from "./errors";
import { type Item, NOISE } from "./items";
import { type Rng, seeded } from "./rng";
import type { Catalog, Source } from "./sources";
import type { State } from "./state";

interface StageSpec {
  name: string;
  label: string;
  /** Keys into the catalog. */
  sources: readonly string[];
  /** Black screen, audio only. */
  dim: boolean;
  /** Volume falls across the whole stage. */
  fade: boolean;
  /** Alternate between sources instead of one then the next. */
  interleave: boolean;
}

const STAGES: Record<string, StageSpec> = {
  burn: {
    name: "burn",
    label: "Burn off",
    sources: ["films", "cartoons"],
    dim: false,
    fade: false,
    interleave: true,
  },
  settle: {
    name: "settle",
    label: "Settle",
    sources: ["book", "radio"],
    dim: true,
    fade: false,
    interleave: false,
  },
  drift: {
    name: "drift",
    label: "Drift",
    sources: ["ambient"],
    dim: true,
    fade: true,
    interleave: false,
  },
};

interface Profile {
  buzz: string;
  label: string;
  /** Stage name and minutes, in playing order. */
  stages: readonly (readonly [string, number])[];
}

export const PROFILES: readonly Profile[] = [
  { buzz: "wired", label: "Wired", stages: [["burn", 15], ["settle", 20], ["drift", 25]] },
  { buzz: "buzzy", label: "Buzzy", stages: [["burn", 10], ["settle", 15], ["drift", 20]] },
  { buzz: "nearly", label: "Nearly gone", stages: [["settle", 10], ["drift", 20]] },
];

/** What the start screen shows, in display order. */
export function profiles(): { buzz: string; label: string; minutes: number }[] {
  return PROFILES.map((p) => ({
    buzz: p.buzz,
    label: p.label,
    minutes: p.stages.reduce((sum, [, minutes]) => sum + minutes, 0),
  }));
}

export interface Stage {
  name: string;
  label: string;
  minutes: number;
  dim: boolean;
  fade: boolean;
  queue: Item[];
}

export interface Plan {
  buzz: string;
  stages: Stage[];
}

/**
 * Plans tonight's session. Throws BadRequest for an unknown `buzz`.
 *
 * Always resolves to a plan that can play: a source that fails contributes
 * nothing, and every dimmed stage ends with the locally served noise.
 */
export async function buildPlan(
  buzz: string,
  catalog: Catalog,
  state: State,
  rng: Rng,
): Promise<Plan> {
  const profile = PROFILES.find((p) => p.buzz === buzz);
  if (!profile) throw new BadRequest(`unknown buzz level ${JSON.stringify(buzz)}`);

  // Each job gets its own generator, seeded in a fixed order, so a seeded plan
  // is reproducible even though the sources run concurrently.
  const jobs: Promise<Item[]>[] = [];
  const perStage: number[] = [];
  for (const [name, minutes] of profile.stages) {
    const present = STAGES[name]!.sources
      .map((key) => catalog[key])
      .filter((source): source is Source => source !== undefined);
    perStage.push(present.length);
    for (const source of present) {
      const jobRng = seeded(Math.floor(rng() * 2 ** 32));
      const budget_s = (minutes * 60) / present.length;
      jobs.push(
        source.items(state, jobRng, budget_s).catch((err) => {
          // One broken source must not cost the user their night.
          console.error("source failed", err);
          return [];
        }),
      );
    }
  }
  const results = await Promise.all(jobs);

  const stages: Stage[] = [];
  let next = 0;
  profile.stages.forEach(([name, minutes], i) => {
    const spec = STAGES[name]!;
    const lists = results.slice(next, next + perStage[i]!);
    next += perStage[i]!;
    const queue = spec.interleave ? interleave(lists) : lists.flat();
    if (spec.dim) queue.push(NOISE);
    if (queue.length > 0) {
      stages.push({ name, label: spec.label, minutes, dim: spec.dim, fade: spec.fade, queue });
    }
  });
  return { buzz, stages };
}

function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      if (i < list.length) out.push(list[i]!);
    }
  }
  return out;
}
