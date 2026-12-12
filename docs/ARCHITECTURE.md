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

```
{
  "type": "started" | "skipped" | "progress" | "finished",
  "id": <Item.id>,
  "group": <Item.group>,
  "serial_index": <Item.serial_index>,
  "position_s": <number, optional>
}
```

| type | sent when | effect |
|---|---|---|
| `started` | the item first produces output | marks `id` seen |
| `skipped` | "Not this" | rejects `group` for good; drops the bookmark if it is the book |
| `progress` | every 15 s, and on leaving a stage or stopping; serial items only | bookmark = (chapter, `position_s`) |
| `finished` | the item played to its end | serial items: bookmark = next chapter, 0 |

A `progress` or `finished` report for a chapter earlier than the bookmark is
ignored by both servers, so reports that arrive out of order cannot move the
bookmark back.

The page sends all five fields to either server and ignores every failure:
reports are best effort and must never interrupt playback. All POSTs must be
`Content-Type: application/json` (415 otherwise), which stops other sites' forms
from posting here. Bad types and non-numeric positions are 400.

The two servers differ in how they tie a report to an item:

- **Python server.** Looks `id` up in the most recent plan this process made
  and ignores `group` and `serial_index`. An id from before a restart is 409.
- **Worker.** Keeps no memory of plans, so it trusts `group` and
  `serial_index` from the page, after checking that for a chapter
  `id == group + "#" + serial_index`. The data is the caller's own history, so
  a caller who lies only spoils their own.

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

## The hosted Worker (`worker/`)

The same page and API on Cloudflare, in TypeScript, deployed at
`somnus.vhata.workers.dev` behind Cloudflare Access; see `worker/README.md`. The Python server and the Worker are two implementations
of the contracts above and must stay in step until the Python one is retired
(`retire-python-server` in `TODO.md`).

```
 browser                      Cloudflare
+-----------+  static files  +------------------------------------------+
| app.js    | <------------- | public/  (built from somnus/static)      |
|           |                |                                          |
|           |  /api/*        | src/index.ts -> access.ts (who is this?) |
|           |  /noise.wav    |   -> planner.ts -> sources.ts            |
|           | -------------> |   -> events.ts          |          |     |
+-----------+                |                    archive.ts   store.ts |
                             +------------------------|-----------|-----+
                                                 archive.org     D1
```

- `worker/src/items.ts`, `archive.ts`, `sources.ts`, `planner.ts`: ports of the
  Python modules of the same names, with the same behaviour and the same tests.
  A change to one side's planning or sources is made on both.
- `worker/src/state.ts`: one user's history in memory for one request. Changes
  are recorded as a list of operations.
- `worker/src/store.ts`: loads a user's history from D1 in one round trip and
  writes the recorded operations back as one batch. The only code that knows
  the tables.
- `worker/src/events.ts`: validates a report and applies it to a `State`.
- `worker/src/access.ts`: turns a request into a user id, or refuses it.
- `worker/src/range.ts`: byte ranges for `/noise.wav`.
- `worker/scripts/build-assets.mjs`: fills `worker/public/` with the page and a
  generated `noise.wav`. `public/` is build output and is not tracked.

### Who the user is

`AUTH_MODE` is `access` in `wrangler.jsonc`. Every `/api/*` request must then
carry a Cloudflare Access token (`Cf-Access-Jwt-Assertion`) that verifies
against the team's published keys with the configured audience. The user id is
the token's email, lower-cased, or its subject. No token or a bad one is 403.
Missing `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` is 500 for every API request.
`AUTH_MODE=none` gives everyone the user id `local` and is honoured only when
the request's hostname is localhost. Static files are not checked by the
Worker; Access in front of the hostname covers them.

### D1 tables (`worker/migrations/`)

```
seen    (user_id, item_id, at)              PRIMARY KEY (user_id, item_id)
skipped (user_id, grp, at)                  PRIMARY KEY (user_id, grp)
serial  (user_id, grp, idx, position_s)     PRIMARY KEY (user_id)
```

The same information as the Python state file, one set of rows per user. Read
and written only through `store.ts`. A schema change is a new numbered
migration file, never an edit to an existing one.

### Differences from the Python server

- No on-disk Archive cache. Archive requests ask Cloudflare's edge to cache the
  response for a week. There is no stale copy to fall back on when the Archive
  is down; the noise fallback covers that.
- `/noise.wav` is generated when the Worker is built, not on first request.
  The Worker serves it with Range support itself, because the local static
  file layer was seen to ignore Range.
- No `somnus plan` equivalent.
- Small differences that do not change what plays: download URLs leave
  `'()!*` unescaped where Python escapes them, a search result whose
  identifier is not a string is an error where Python coerces it, and API
  responses are `no-store` where Python sends `no-cache`.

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
- **The hosted API is closed unless Access vouches for the caller.** A
  deployment with no Access settings, or left on `AUTH_MODE=none`, serves no
  API. Enforced by `turns away anything else` and `is closed when the
  deployment is not configured` in `worker/test/http.test.ts`.
- **One user never sees another's history.** Every D1 row is keyed by user id
  and every query filters on it. Enforced by `users do not see each other's
  history` in `worker/test/state.test.ts`.
- **The Worker's invariants mirror the Python ones.** Offline plans, Drift
  last, and rejections are enforced again in `worker/test/`.

## Known rough edges

- **Planning and sources exist twice**, in Python and TypeScript, kept in step
  by hand and by parallel tests until `retire-python-server`.
- **No full session has run on the deployed Worker.** Checked on Cloudflare:
  Access redirects anyone not logged in, on every path; a logged-in request
  to `/api/profiles` is accepted, so the token check works against the real
  keys; `/noise.wav` answers a Range request with 206; plain static files
  ignore Range in production too. Not yet seen there: a plan request, a write
  to D1, edge caching of Archive responses (`hosted-first-session`).
- **CPU time per plan is unmeasured.** Planning parses up to about thirty
  Archive responses, some of them several hundred kilobytes. Measured on a
  laptop that is tens of milliseconds, which may be more than Cloudflare's
  free plan allows a request.
- **Each report from the page reads and rewrites through D1**, including a
  progress report every 15 seconds. Fine for one user; revisit before opening
  the site to many.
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
