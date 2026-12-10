# Architecture

Somnus is a local HTTP server that plans a wind-down session and remembers
history, and one web page that plays the plan. The server chooses; the page
plays, keeps time and reports back. Reasons are in `docs/DECISIONS.md`.

```
 browser (laptop or phone)                    laptop
+---------------------------+   HTTP/JSON   +---------------------------------+
| static/app.js             | ------------> | server.py  Handler -> App       |
|  stage clock, fade,       |  GET  /api/profiles       |                     |
|  <video>/<audio>, reports |  POST /api/session        v                     |
|                           |  POST /api/event     planner.build_plan         |
|                           |  GET  /noise.wav          |                     |
+------------+--------------+               |      sources.py (catalog)       |
             |                              |       |              |          |
             | media, direct                |  archive.py       state.py      |
             v                              |   (cache/)      (state.json)    |
   archive.org, somafm.com  <---- HTTPS ----+-- search + metadata             |
                                            +---------------------------------+
```

Media goes from the upstream straight to the browser. The server only fetches
search results and item metadata.

## Layout

- `somnus/items.py`: `Item`, the unit of playback, and the built-in noise item.
  Knows nothing about where items come from.
- `somnus/archive.py`: Internet Archive search and metadata, the on-disk cache, and
  the functions that pick playable files out of an item. Knows nothing about
  stages, state or `Item`.
- `somnus/state.py`: the state file. Seen times, rejections, the audiobook
  bookmark. Knows nothing about the Archive.
- `somnus/sources.py`: turns upstreams into `Item`s, consulting state to avoid
  repeats and rejections. `default_catalog` is the list of what exists.
- `somnus/planner.py`: stages, profiles and `build_plan`. Refers to sources by
  catalog key only.
- `somnus/noise.py`: generates the brown noise WAV.
- `somnus/server.py`: `App` (the behaviour, no HTTP) and `Handler` (the HTTP, no
  behaviour).
- `somnus/cli.py`: argument parsing and wiring. The only place that decides file
  locations.
- `somnus/static/`: the page. No choosing happens here; anything that could be
  decided in Python is.
- `tests/fixtures/`: trimmed real Archive responses. `tests/conftest.py` serves
  them through `FakeFetch`.

## Contracts

### Plan (server to page, `POST /api/session`)

Request `{"buzz": "wired" | "buzzy" | "nearly"}`. Response:

```
{
  "buzz": "buzzy",
  "stages": [
    {
      "name": "burn" | "settle" | "drift",
      "label": "Burn off",        // shown to the user
      "minutes": 10,              // stage length on the page's clock
      "dim": false,               // true: black screen, controls hidden until tapped
      "fade": false,              // true: volume falls across the whole stage
      "queue": [ Item, ... ]      // never empty
    }
  ]
}
```

The page plays a stage's queue in order until `minutes` have passed, then moves to
the next stage, and ends after the last. An item that errors or fails to start
within 25 seconds is passed over. Produced by `planner.build_plan`, serialised
with `dataclasses.asdict`; consumed by `static/app.js`. Unknown `buzz` is a 400.

### Item

```
{
  "id": "ia:adventures_holmes#0", // unique within a plan; what events refer to
  "group": "ia:adventures_holmes",// what "Not this" rejects
  "title": "...",
  "kind": "video" | "audio",      // which element plays it
  "url": "https://...",           // absolute, or a path on this server
  "source": "book",               // catalog key, or "builtin"
  "credit_url": "",               // may be empty
  "duration_s": 3906.0,           // may be null (streams, loops)
  "start_s": 0.0,                 // seek here before playing
  "loop": false,
  "serial_index": 0               // chapter number for the audiobook, else null
}
```

"Not this" also passes over every following queue item with the same `group`.
Id prefixes in use: `ia:` (Internet Archive identifier, with `/file` for a radio
episode and `#n` for a chapter), `soma:`, `builtin:`. Adding a field is safe.
Renaming or removing one means changing `app.js` in the same commit.

### Events (page to server, `POST /api/event`)

`{"type": ..., "id": <Item.id>, "position_s": <number, optional>}`

| type | sent when | effect |
|---|---|---|
| `started` | the item first produces output | marks `id` seen |
| `skipped` | "Not this" | rejects `group` for good; drops the bookmark if it is the book |
| `progress` | every 15 s, and on leaving a stage or stopping; serial items only | bookmark = (chapter, `position_s`) |
| `finished` | the item played to its end | serial items: bookmark = next chapter, 0 |

The id must belong to the most recent plan this server process made; otherwise
409. Bad types and non-numeric positions are 400. The page ignores every failure:
reports are best effort and must never interrupt playback. All POSTs must be
`Content-Type: application/json` (415 otherwise), which stops other sites' forms
from posting here.

### Profiles (`GET /api/profiles`)

`[{"buzz": "wired", "label": "Wired", "minutes": 60}, ...]` in display order. The
page builds its start buttons from this, so the planner's `PROFILES` is the only
place a session shape is defined.

### Source (`sources.Source` protocol)

`items(state, rng, budget_s) -> list[Item]`. Returns items to cover roughly
`budget_s` of playing time. Must return `[]`, not raise, when its upstream is
unavailable. May write to state (the serial source records the book it chose).
Sources run concurrently on a thread pool; `State` is locked, and each call gets
its own `Random`.

### State file (`$SOMNUS_HOME/state.json`, default `~/.local/state/somnus/`)

```
{
  "seen":    {"<item id>": <unix time last started>},
  "skipped": {"<group>": <unix time rejected>},
  "serial":  {"group": "ia:...", "index": 2, "position_s": 431.0} | null
}
```

Written atomically on every change by `state.State`, the only reader and writer.
A file that cannot be parsed is renamed `state.damaged` and a fresh one started.
To undo a rejection, delete its line under `skipped`. `cache/` beside it holds
Archive responses for a week and can be deleted at any time.

## Invariants

- **Every plan can play with no network.** A failing source contributes nothing
  and every dimmed stage ends with the local noise item. Enforced by
  `test_offline_still_gives_a_playable_night` and
  `test_every_dimmed_stage_ends_in_noise`.
- **A plan always ends with Drift.** The session must end in a fade to silence,
  never on speech. Enforced by `test_every_dimmed_stage_ends_in_noise`.
- **A rejected group is never offered again.** Enforced per source in
  `tests/test_sources.py` and end to end by
  `test_skipping_a_chapter_rejects_the_book_for_good`.
- **Looking does not change anything.** `somnus plan` reads state with
  `persist=False`. Enforced by `test_a_read_only_view_never_writes`.
- **Tests never touch the network.** Not enforced by a test; `conftest.py`'s
  `FakeFetch` is the only fetcher the tests construct.

## Known rough edges

- **The page has no automated tests.** Its timing, fade and event logic are only
  exercised by a sped-up headless run (`?speed=120`), done by hand.
- **The stage clock is wall time since the stage began.** If the device suspends
  the page for ten minutes, the stage is ten minutes further on when it wakes.
- **"Not this" has no undo in the interface.** One sleepy mis-tap rejects a whole
  book. The state file can be edited by hand.
- **Titles are whatever the uploader wrote**, including file names for some radio
  episodes.
- **The radio blocklist is a list of title words** (`FRIGHTENING` in
  `sources.py`), so a frightening show with a mild name gets through.
- **Stream volume fades are linear**, which is not how loudness is heard. Untuned
  until someone has listened to it.
