// Internet Archive search and item metadata. No account or key is needed.
// A port of somnus/archive.py; the on-disk cache there is Cloudflare's edge
// cache here.

const SEARCH_URL = "https://archive.org/advancedsearch.php";
const USER_AGENT = "somnus/0.1 (personal wind-down player)";
const WEEK_S = 7 * 24 * 3600;
const TIMEOUT_MS = 8000;

// In order of preference. Smaller encodes first: this is bedtime, not a cinema.
const VIDEO_FORMATS = ["512Kb MPEG4", "h.264", "h.264 IA", "MPEG4", "HiRes MPEG4"];
const AUDIO_FORMATS = ["64Kbps MP3", "VBR MP3", "128Kbps MP3", "MP3"];

/** The Archive could not be reached or answered with something unusable. */
export class ArchiveError extends Error {}

export type FetchJson = (url: string) => Promise<unknown>;

export const httpGetJson: FetchJson = async (url) => {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Search results and metadata change slowly; let the edge keep them.
      cf: { cacheEverything: true, cacheTtl: WEEK_S },
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return await response.json();
  } catch (err) {
    throw new ArchiveError(`${url}: ${err instanceof Error ? err.message : String(err)}`);
  }
};

export interface MediaFile {
  name: string;
  title: string;
  duration_s: number | null;
}

export interface Doc {
  identifier: string;
  title: string;
}

interface FileEntry {
  name?: unknown;
  format?: unknown;
  length?: unknown;
  title?: unknown;
}

export interface Metadata {
  metadata?: { title?: unknown };
  files: FileEntry[];
}

/** Seconds from an Archive `length`, which is "644.28" or "65:06" or "1:05:06". */
export function parseLength(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "") return null;
  let total = 0;
  for (const part of text.split(":")) {
    // The plain decimal forms Python's float() accepts, so both servers read a
    // length alike. Its "inf", "nan" and "1_0" are refused here.
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(part.trim())) return null;
    total = total * 60 + Number(part);
  }
  return total;
}

/** Archive fields are a string, or a list of strings when repeated. */
export function asText(value: unknown, fallback = ""): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ? String(first) : fallback;
}

export function fileUrl(identifier: string, name: string): string {
  const path = name.split("/").map(encodeURIComponent).join("/");
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${path}`;
}

export function detailsUrl(identifier: string): string {
  return `https://archive.org/details/${encodeURIComponent(identifier)}`;
}

type Chunk = readonly [kind: number, value: number, text: string];

/**
 * Orders "part2" before "part10": digit runs compare as numbers and the rest
 * as lower-cased text, digits first. The same key as `_natural_key` in
 * somnus/archive.py, because the audiobook bookmark is an index into this
 * order and both servers must agree on it.
 */
function naturalKey(name: string): Chunk[] {
  return name
    .split(/(\d+)/)
    .map((part) => (/^\d+$/.test(part) ? [0, Number(part), ""] : [1, 0, part.toLowerCase()]));
}

function compareKeys(a: Chunk[], b: Chunk[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const [kindA, valueA, textA] = a[i]!;
    const [kindB, valueB, textB] = b[i]!;
    if (kindA !== kindB) return kindA - kindB;
    if (valueA !== valueB) return valueA - valueB;
    if (textA !== textB) return textA < textB ? -1 : 1;
  }
  return a.length - b.length;
}

function mediaFile(entry: FileEntry): MediaFile {
  const name = String(entry.name);
  return { name, title: asText(entry.title, name), duration_s: parseLength(entry.length) };
}

function withExtension(meta: Metadata, extension: string): FileEntry[] {
  return (meta.files ?? []).filter((f) => String(f.name ?? "").toLowerCase().endsWith(extension));
}

/** The best browser-playable video in an item, or null. */
export function videoFile(meta: Metadata): MediaFile | null {
  const files = withExtension(meta, ".mp4");
  for (const format of VIDEO_FORMATS) {
    const entry = files.find((f) => f.format === format);
    if (entry) return mediaFile(entry);
  }
  return null;
}

/** An item's audio tracks in playing order, in one format only. */
export function audioFiles(meta: Metadata): MediaFile[] {
  const files = withExtension(meta, ".mp3");
  for (const format of AUDIO_FORMATS) {
    const chosen = files.filter((f) => f.format === format).map(mediaFile);
    if (chosen.length > 0) {
      const keyed = chosen.map((file) => ({ file, key: naturalKey(file.name) }));
      return keyed.sort((a, b) => compareKeys(a.key, b.key)).map((entry) => entry.file);
    }
  }
  return [];
}

export class Archive {
  constructor(private readonly fetchJson: FetchJson = httpGetJson) {}

  /** The most-downloaded items matching `query`. */
  async search(query: string, rows = 100): Promise<Doc[]> {
    const params = new URLSearchParams([
      ["q", query],
      ["fl[]", "identifier"],
      ["fl[]", "title"],
      ["rows", String(rows)],
      ["sort[]", "downloads desc"],
      ["output", "json"],
    ]);
    const data = (await this.fetchJson(`${SEARCH_URL}?${params}`)) as {
      response?: { docs?: unknown };
    } | null;
    const docs = data?.response?.docs;
    if (!Array.isArray(docs) || docs.some((d) => typeof d?.identifier !== "string")) {
      throw new ArchiveError(`unexpected search response for ${JSON.stringify(query)}`);
    }
    return docs.map((d: { identifier: string; title?: unknown }) => ({
      identifier: d.identifier,
      title: asText(d.title, d.identifier),
    }));
  }

  async metadata(identifier: string): Promise<Metadata> {
    const url = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
    const data = (await this.fetchJson(url)) as Partial<Metadata> | null;
    if (!data || typeof data !== "object" || !Array.isArray(data.files)) {
      throw new ArchiveError(`no files listed for ${JSON.stringify(identifier)}`);
    }
    return data as Metadata;
  }
}
