// Where items come from. Each source fills part of one stage's queue.
// A port of somnus/sources.py.

import {
  type Archive,
  ArchiveError,
  asText,
  audioFiles,
  detailsUrl,
  type Doc,
  fileUrl,
  videoFile,
} from "./archive";
import { type Item, makeItem } from "./items";
import { type Rng, shuffle } from "./rng";
import type { State } from "./state";

/** Progress saved while asleep overshoots; start this far back. */
export const REWIND_S = 120;

export interface Source {
  /**
   * Items to cover about `budget_s` of playing time. Resolves to an empty
   * list, and never rejects, when the upstream is unavailable.
   */
  items(state: State, rng: Rng, budget_s: number): Promise<Item[]>;
}

/** An unreachable Archive means "nothing more to offer"; anything else is a bug. */
function unlessArchiveError(err: unknown): void {
  if (!(err instanceof ArchiveError)) throw err;
  console.warn("archive unavailable:", err.message);
}

/**
 * Search results, shuffled, least recently seen first. Leaves out anything
 * rejected, and any title containing an `unwanted` word.
 */
async function candidates(
  archive: Archive,
  query: string,
  state: State,
  rng: Rng,
  unwanted: readonly string[] = [],
): Promise<Doc[]> {
  const docs = (await archive.search(query)).filter(
    (d) =>
      !state.isSkipped(`ia:${d.identifier}`) &&
      !unwanted.some((word) => d.title.toLowerCase().includes(word)),
  );
  shuffle(docs, rng);
  // Array.prototype.sort is stable, so the shuffle decides ties.
  return docs.sort((a, b) => state.seenAt(`ia:${a.identifier}`) - state.seenAt(`ia:${b.identifier}`));
}

/** Short films from an Archive collection, one item each. */
export class ArchiveVideos implements Source {
  constructor(
    readonly name: string,
    private readonly archive: Archive,
    private readonly query: string,
    private readonly maxItems = 3,
    private readonly maxDurationS = 20 * 60,
  ) {}

  async items(state: State, rng: Rng, budget_s: number): Promise<Item[]> {
    const out: Item[] = [];
    try {
      let total = 0;
      const docs = await candidates(this.archive, this.query, state, rng);
      for (const doc of docs.slice(0, this.maxItems * 3)) {
        const video = videoFile(await this.archive.metadata(doc.identifier));
        if (video === null || (video.duration_s ?? 0) > this.maxDurationS) continue;
        out.push(
          makeItem({
            id: `ia:${doc.identifier}`,
            group: `ia:${doc.identifier}`,
            title: doc.title,
            kind: "video",
            url: fileUrl(doc.identifier, video.name),
            source: this.name,
            credit_url: detailsUrl(doc.identifier),
            duration_s: video.duration_s,
          }),
        );
        total += video.duration_s ?? 0;
        if (out.length >= this.maxItems || total >= budget_s) break;
      }
    } catch (err) {
      // Whatever was gathered before the Archive failed is still worth playing.
      unlessArchiveError(err);
    }
    return out;
  }
}

/** One episode from each of a few shows, so rejecting a show leaves the others. */
export class ArchiveEpisodes implements Source {
  constructor(
    readonly name: string,
    private readonly archive: Archive,
    private readonly query: string,
    /** Lower-case words that rule a show out by title. */
    private readonly unwanted: readonly string[] = [],
    private readonly maxItems = 2,
  ) {}

  async items(state: State, rng: Rng, _budget_s: number): Promise<Item[]> {
    const out: Item[] = [];
    try {
      const docs = await candidates(this.archive, this.query, state, rng, this.unwanted);
      for (const doc of docs.slice(0, this.maxItems * 2)) {
        const episodes = audioFiles(await this.archive.metadata(doc.identifier));
        if (episodes.length === 0) continue;
        shuffle(episodes, rng);
        const idOf = (name: string) => `ia:${doc.identifier}/${name}`;
        const episode = episodes.reduce((best, e) =>
          state.seenAt(idOf(e.name)) < state.seenAt(idOf(best.name)) ? e : best,
        );
        out.push(
          makeItem({
            id: idOf(episode.name),
            group: `ia:${doc.identifier}`,
            title: `${doc.title}: ${episode.title}`,
            kind: "audio",
            url: fileUrl(doc.identifier, episode.name),
            source: this.name,
            credit_url: detailsUrl(doc.identifier),
            duration_s: episode.duration_s,
          }),
        );
        if (out.length >= this.maxItems) break;
      }
    } catch (err) {
      unlessArchiveError(err);
    }
    return out;
  }
}

/** One audiobook, continued night after night from `state.serial`. */
export class ArchiveSerial implements Source {
  constructor(
    readonly name: string,
    private readonly archive: Archive,
    private readonly query: string,
    private readonly maxItems = 8,
  ) {}

  async items(state: State, rng: Rng, budget_s: number): Promise<Item[]> {
    try {
      // The book in progress may turn out finished or empty.
      for (let attempt = 0; attempt < 3; attempt++) {
        const serial = state.serial;
        if (serial === null) {
          const docs = await candidates(this.archive, this.query, state, rng);
          const first = docs[0];
          if (!first) return [];
          state.setSerial(`ia:${first.identifier}`, 0, 0);
          continue;
        }
        const identifier = serial.group.replace(/^ia:/, "");
        const meta = await this.archive.metadata(identifier);
        const chapters = audioFiles(meta);
        if (serial.index >= chapters.length) {
          state.skip(serial.group);
          continue;
        }
        const book = asText(meta.metadata?.title, identifier);
        const out: Item[] = [];
        let total = 0;
        for (let index = serial.index; index < chapters.length; index++) {
          const chapter = chapters[index]!;
          const resume = index === serial.index;
          const start_s = resume ? Math.max(0, serial.position_s - REWIND_S) : 0;
          out.push(
            makeItem({
              id: `${serial.group}#${index}`,
              group: serial.group,
              title: `${book}: ${chapter.title}`,
              kind: "audio",
              url: fileUrl(identifier, chapter.name),
              source: this.name,
              credit_url: detailsUrl(identifier),
              duration_s: chapter.duration_s,
              start_s,
              serial_index: index,
            }),
          );
          // An unknown length is treated as long enough to fill the stage.
          total += (chapter.duration_s || budget_s) - start_s;
          if (out.length >= this.maxItems || total >= budget_s) break;
        }
        return out;
      }
    } catch (err) {
      unlessArchiveError(err);
    }
    return [];
  }
}

/** Items known in advance, such as a radio stream. */
export class Fixed implements Source {
  constructor(
    readonly name: string,
    private readonly choices: readonly Item[],
  ) {}

  async items(state: State): Promise<Item[]> {
    return this.choices.filter((item) => !state.isSkipped(item.group));
  }
}

export const DRONE_ZONE: Item = makeItem({
  id: "soma:dronezone",
  group: "soma:dronezone",
  title: "SomaFM Drone Zone",
  kind: "audio",
  url: "https://ice4.somafm.com/dronezone-128-mp3",
  source: "ambient",
  credit_url: "https://somafm.com/dronezone/",
});

/** Old radio had a lot of horror and suspense. Not at bedtime. */
export const FRIGHTENING = [
  "horror",
  "suspense",
  "lights out",
  "inner sanctum",
  "quiet, please",
  "quiet please",
  "mysterious traveler",
  "weird circle",
  "witch's tale",
  "the shadow",
  "escape",
];

export type Catalog = Record<string, Source>;

export function defaultCatalog(archive: Archive): Catalog {
  return {
    films: new ArchiveVideos("films", archive, "collection:prelinger AND mediatype:movies"),
    cartoons: new ArchiveVideos(
      "cartoons",
      archive,
      "collection:classic_cartoons AND mediatype:movies",
    ),
    book: new ArchiveSerial("book", archive, "collection:librivoxaudio AND mediatype:audio"),
    radio: new ArchiveEpisodes(
      "radio",
      archive,
      "collection:oldtimeradio AND mediatype:audio",
      FRIGHTENING,
    ),
    ambient: new Fixed("ambient", [DRONE_ZONE]),
  };
}
