import { expect, it } from "vitest";

import { seeded } from "../src/rng";
import {
  ArchiveEpisodes,
  ArchiveSerial,
  ArchiveVideos,
  DRONE_ZONE,
  Fixed,
  FRIGHTENING,
  REWIND_S,
} from "../src/sources";
import { State } from "../src/state";
import { FakeArchive, FIXTURES } from "./fake";

const FILMS = "collection:prelinger AND mediatype:movies";
const BOOKS = "collection:librivoxaudio AND mediatype:audio";
const RADIO = "collection:oldtimeradio AND mediatype:audio";

it("videos become items", async () => {
  const source = new ArchiveVideos("films", new FakeArchive().archive(), FILMS);
  const [item, ...rest] = await source.items(new State(), seeded(1), 600);
  expect(rest).toEqual([]);
  expect(item).toMatchObject({
    id: "ia:Sleepfor1950",
    group: "ia:Sleepfor1950",
    kind: "video",
    url: "https://archive.org/download/Sleepfor1950/Sleepfor1950_512kb.mp4",
    credit_url: "https://archive.org/details/Sleepfor1950",
    title: "Sleep for Health",
    source: "films",
    start_s: 0,
    loop: false,
    serial_index: null,
  });
});

it("videos leave out rejected and overlong films", async () => {
  const archive = new FakeArchive().archive();
  const state = new State();
  state.skip("ia:Sleepfor1950");
  expect(await new ArchiveVideos("films", archive, FILMS).items(state, seeded(1), 600)).toEqual([]);

  const shortOnly = new ArchiveVideos("films", archive, FILMS, 3, 300);
  expect(await shortOnly.items(new State(), seeded(1), 600)).toEqual([]);
});

it("videos offer unseen before seen", async () => {
  const fake = new FakeArchive();
  fake.collections.prelinger!.push(["popeye_shuteye_popeye", "Shuteye Popeye"]);
  const state = new State();
  state.markSeen("ia:Sleepfor1950");
  const source = new ArchiveVideos("films", fake.archive(), FILMS);
  for (let seed = 0; seed < 5; seed++) {
    const items = await source.items(state, seeded(seed), 3600);
    expect(items.map((i) => i.id)).toEqual(["ia:popeye_shuteye_popeye", "ia:Sleepfor1950"]);
  }
});

it("videos stop once the budget is covered", async () => {
  const fake = new FakeArchive();
  fake.collections.prelinger!.push(["popeye_shuteye_popeye", "Shuteye Popeye"]);
  const source = new ArchiveVideos("films", fake.archive(), FILMS);
  expect(await source.items(new State(), seeded(1), 60)).toHaveLength(1);
});

it("videos keep what was found before the Archive failed", async () => {
  const fake = new FakeArchive();
  fake.collections.prelinger!.push(["popeye_shuteye_popeye", "Shuteye Popeye"]);
  const state = new State();
  state.markSeen("ia:popeye_shuteye_popeye"); // So the film is fetched first.
  const fetchJson = fake.fetchJson;
  fake.fetchJson = async (url) => {
    if (url.includes("/metadata/popeye")) fake.down = true;
    return fetchJson(url);
  };
  const items = await new ArchiveVideos("films", fake.archive(), FILMS).items(state, seeded(1), 3600);
  expect(items.map((i) => i.id)).toEqual(["ia:Sleepfor1950"]);
});

it("a new book starts at the beginning and is remembered", async () => {
  const state = new State();
  const source = new ArchiveSerial("book", new FakeArchive().archive(), BOOKS);
  const items = await source.items(state, seeded(1), 900);
  // The first chapter is over an hour, so one covers a fifteen-minute stage.
  expect(items.map((i) => i.id)).toEqual(["ia:adventures_holmes#0"]);
  expect(items[0]).toMatchObject({
    group: "ia:adventures_holmes",
    serial_index: 0,
    start_s: 0,
    title: "The Adventures of Sherlock Holmes: 01 - A Scandal in Bohemia",
  });
  expect(state.serial?.group).toBe("ia:adventures_holmes");
});

it("a book resumes a little before where it stopped", async () => {
  const state = new State();
  state.setSerial("ia:adventures_holmes", 1, 3500);
  const source = new ArchiveSerial("book", new FakeArchive().archive(), BOOKS);
  const items = await source.items(state, seeded(1), 900);
  // Under a minute is left of chapter two, so chapter three follows.
  expect(items.map((i) => i.serial_index)).toEqual([1, 2]);
  expect(items[0]?.start_s).toBe(3500 - REWIND_S);
  expect(items[1]?.start_s).toBe(0);
});

it("a finished book is retired and another chosen", async () => {
  const fake = new FakeArchive();
  fake.collections.librivoxaudio!.push(["second_book", "Second Book"]);
  fake.metadata.second_book = FIXTURES.adventures_holmes;
  const state = new State();
  state.setSerial("ia:adventures_holmes", 3, 0); // Past the last chapter.

  const items = await new ArchiveSerial("book", fake.archive(), BOOKS).items(state, seeded(1), 900);
  expect(items[0]?.id).toBe("ia:second_book#0");
  expect(state.isSkipped("ia:adventures_holmes")).toBe(true);
});

it("no books left gives nothing", async () => {
  const state = new State();
  state.skip("ia:adventures_holmes");
  const source = new ArchiveSerial("book", new FakeArchive().archive(), BOOKS);
  expect(await source.items(state, seeded(1), 900)).toEqual([]);
});

it("radio offers the least recently heard episode", async () => {
  const source = new ArchiveEpisodes("radio", new FakeArchive().archive(), RADIO);
  const state = new State();
  const heard = new Set<string>();
  for (let seed = 0; seed < 5; seed++) {
    const items = await source.items(state, seeded(seed), 900);
    expect(items).toHaveLength(1);
    const item = items[0]!;
    expect(item.group).toBe("ia:OTRR_Dragnet_Singles");
    expect(heard.has(item.id)).toBe(false);
    heard.add(item.id);
    state.markSeen(item.id);
  }
  expect(heard.size).toBe(5); // The fixture has five episodes.
});

it("radio leaves out frightening shows", async () => {
  const fake = new FakeArchive();
  fake.collections.oldtimeradio = [["lights_out", "Lights Out (Old Time Radio)"]];
  fake.metadata.lights_out = FIXTURES.OTRR_Dragnet_Singles;
  const anything = new ArchiveEpisodes("radio", fake.archive(), RADIO);
  expect(await anything.items(new State(), seeded(1), 900)).not.toEqual([]);
  const careful = new ArchiveEpisodes("radio", fake.archive(), RADIO, FRIGHTENING);
  expect(await careful.items(new State(), seeded(1), 900)).toEqual([]);
});

it("archive sources give nothing when offline", async () => {
  const fake = new FakeArchive();
  fake.down = true;
  const archive = fake.archive();
  const state = new State();
  expect(await new ArchiveVideos("films", archive, FILMS).items(state, seeded(1), 600)).toEqual([]);
  expect(await new ArchiveSerial("book", archive, BOOKS).items(state, seeded(1), 600)).toEqual([]);
  expect(await new ArchiveEpisodes("radio", archive, RADIO).items(state, seeded(1), 600)).toEqual(
    [],
  );
});

it("a fixed source respects rejection", async () => {
  const source = new Fixed("ambient", [DRONE_ZONE]);
  const state = new State();
  expect(await source.items(state)).toEqual([DRONE_ZONE]);
  state.skip(DRONE_ZONE.group);
  expect(await source.items(state)).toEqual([]);
});
