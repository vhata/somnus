// The unit of playback, as sent to the page. The shape is the Item contract
// in docs/ARCHITECTURE.md and must match somnus/items.py field for field.

export interface Item {
  id: string;
  /** What "Not this" rejects: the film, or for a chapter the whole book. */
  group: string;
  title: string;
  kind: "video" | "audio";
  url: string;
  source: string;
  credit_url: string;
  duration_s: number | null;
  start_s: number;
  loop: boolean;
  serial_index: number | null;
}

type Required = "id" | "group" | "title" | "kind" | "url" | "source";

export function makeItem(fields: Pick<Item, Required> & Partial<Item>): Item {
  return {
    credit_url: "",
    duration_s: null,
    start_s: 0,
    loop: false,
    serial_index: null,
    ...fields,
  };
}

export const NOISE: Item = makeItem({
  id: "builtin:brown-noise",
  group: "builtin:brown-noise",
  title: "Brown noise",
  kind: "audio",
  url: "/noise.wav",
  source: "builtin",
  loop: true,
});
