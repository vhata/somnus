// A stand-in for the Internet Archive built from the same recorded responses
// the Python tests use (tests/fixtures at the repository root).

import dragnet from "../../tests/fixtures/meta_OTRR_Dragnet_Singles.json";
import sleep from "../../tests/fixtures/meta_Sleepfor1950.json";
import holmes from "../../tests/fixtures/meta_adventures_holmes.json";
import popeye from "../../tests/fixtures/meta_popeye_shuteye_popeye.json";
import { Archive, ArchiveError, type FetchJson, type Metadata } from "../src/archive";

export const FIXTURES: Record<string, Metadata> = {
  Sleepfor1950: sleep as Metadata,
  popeye_shuteye_popeye: popeye as Metadata,
  adventures_holmes: holmes as Metadata,
  OTRR_Dragnet_Singles: dragnet as Metadata,
};

/** Answers Archive URLs from fixtures. Set `down` to simulate no network. */
export class FakeArchive {
  down = false;
  calls: string[] = [];
  /** What each collection's search returns: [identifier, title]. */
  collections: Record<string, [string, string][]> = {
    prelinger: [["Sleepfor1950", "Sleep for Health"]],
    classic_cartoons: [["popeye_shuteye_popeye", "Shuteye Popeye"]],
    librivoxaudio: [["adventures_holmes", "The Adventures of Sherlock Holmes"]],
    oldtimeradio: [["OTRR_Dragnet_Singles", "Dragnet - Single Episodes"]],
  };
  metadata: Record<string, unknown> = { ...FIXTURES };

  fetchJson: FetchJson = async (url) => {
    this.calls.push(url);
    if (this.down) throw new ArchiveError("network is down");
    const parsed = new URL(url);
    if (parsed.pathname.startsWith("/metadata/")) {
      const identifier = decodeURIComponent(parsed.pathname.slice("/metadata/".length));
      return this.metadata[identifier] ?? {};
    }
    const query = parsed.searchParams.get("q") ?? "";
    for (const [collection, docs] of Object.entries(this.collections)) {
      if (query.includes(`collection:${collection}`)) {
        return { response: { docs: docs.map(([identifier, title]) => ({ identifier, title })) } };
      }
    }
    return { response: { docs: [] } };
  };

  archive(): Archive {
    return new Archive(this.fetchJson);
  }
}
