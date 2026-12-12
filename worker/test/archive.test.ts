import { describe, expect, it } from "vitest";

import {
  Archive,
  ArchiveError,
  asText,
  audioFiles,
  fileUrl,
  parseLength,
  videoFile,
} from "../src/archive";
import { FakeArchive, FIXTURES } from "./fake";

describe("parseLength", () => {
  it.each([
    ["644.28", 644.28],
    ["10:43", 643],
    ["1:05:06", 3906],
    [382, 382],
    [null, null],
    [undefined, null],
    ["", null],
    ["n/a", null],
    ["1e3", 1000],
    [".5", 0.5],
    ["65: 06", 3906],
    ["0x10", null],
    ["1:", null],
  ])("%j -> %j", (value, seconds) => {
    expect(parseLength(value)).toBe(seconds);
  });
});

it("asText takes the first of a list", () => {
  expect(asText(["One", "Two"])).toBe("One");
  expect(asText(null, "fallback")).toBe("fallback");
  expect(asText([], "fallback")).toBe("fallback");
});

it("videoFile prefers the small mp4", () => {
  const video = videoFile(FIXTURES.Sleepfor1950!);
  expect(video?.name).toBe("Sleepfor1950_512kb.mp4");
  expect(video?.duration_s).toBeCloseTo(644.27);
});

it("videoFile is null without an mp4", () => {
  expect(videoFile({ files: [{ name: "film.mpeg", format: "MPEG2" }] })).toBeNull();
});

it("audioFiles use one format, in playing order", () => {
  // The fixture lists both encodes of each chapter, in reverse order.
  const chapters = audioFiles(FIXTURES.adventures_holmes!);
  expect(chapters.map((c) => c.name)).toEqual([
    "adventureholmes_01_doyle_64kb.mp3",
    "adventureholmes_02_doyle_64kb.mp3",
    "adventureholmes_03_doyle_64kb.mp3",
  ]);
  expect(chapters[0]?.title).toBe("01 - A Scandal in Bohemia");
  expect(chapters[0]?.duration_s).toBe(65 * 60 + 6);
});

it("audioFiles sort numbers numerically", () => {
  const files = [10, 2, 1].map((n) => ({ name: `part${n}.mp3`, format: "VBR MP3" }));
  expect(audioFiles({ files }).map((f) => f.name)).toEqual([
    "part1.mp3",
    "part2.mp3",
    "part10.mp3",
  ]);
});

it("audioFiles order names exactly as the Python server does", () => {
  // Each expected order is what somnus.archive.audio_files returns.
  const sorted = (names: string[]) =>
    audioFiles({ files: names.map((name) => ({ name, format: "VBR MP3" })) }).map((f) => f.name);
  expect(sorted(["book_1.mp3", "book_1_part2.mp3", "book_1-2.mp3"])).toEqual([
    "book_1-2.mp3",
    "book_1.mp3",
    "book_1_part2.mp3",
  ]);
  expect(sorted(["Dragnet_49.mp3", "Dragnet-49.mp3", "dragnet_50.mp3"])).toEqual([
    "Dragnet-49.mp3",
    "Dragnet_49.mp3",
    "dragnet_50.mp3",
  ]);
  expect(sorted(["étude.mp3", "Zebra.mp3", "10.mp3", "9.mp3"])).toEqual([
    "9.mp3",
    "10.mp3",
    "Zebra.mp3",
    "étude.mp3",
  ]);
});

it("fileUrl escapes awkward names but keeps folders", () => {
  expect(fileUrl("some_id", "a b#1.mp3")).toBe(
    "https://archive.org/download/some_id/a%20b%231.mp3",
  );
  expect(fileUrl("some_id", "disc 1/track.mp3")).toBe(
    "https://archive.org/download/some_id/disc%201/track.mp3",
  );
});

it("search returns identifier and title, most downloaded first", async () => {
  const fake = new FakeArchive();
  expect(await fake.archive().search("collection:prelinger AND mediatype:movies")).toEqual([
    { identifier: "Sleepfor1950", title: "Sleep for Health" },
  ]);
  expect(fake.calls[0]).toContain("sort%5B%5D=downloads+desc");
});

it("unusable responses are ArchiveErrors", async () => {
  const archive = new Archive(async () => ({ unexpected: true }));
  await expect(archive.search("anything")).rejects.toBeInstanceOf(ArchiveError);
  await expect(archive.metadata("anything")).rejects.toBeInstanceOf(ArchiveError);
  const nothing = new Archive(async () => null);
  await expect(nothing.metadata("anything")).rejects.toBeInstanceOf(ArchiveError);
});
