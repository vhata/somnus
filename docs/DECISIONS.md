# Decisions

What was decided, what was deliberately left out, and what is still open.

**If you are an agent working here:** read **Deferred** before building something
that was not explicitly asked for, and **Open** before asking a question — it may
already be settled, or it may be one of the few that is genuinely yours to raise.

If the user delegates a choice or has no preference, make a reasonable reversible
decision and record it in Settled. Open is for a missing decision you cannot make
from the brief and available evidence, not every choice the brief leaves to you.

## Settled

### The product is a timed descent, not a recommender

`2026-12-10` The brief was "it's late, I'm sleepy but buzzy, there is a lot of media
out there, help me numb my brain and sleep". Somnus plays a fixed sequence that
steps down in stimulation: things to watch, then spoken audio in the dark, then
fading ambient sound, then silence. This was chosen over a browsable library or a
recommendation feed because choosing is itself brain-work, and a feed has no end.
Revisit if the user wants to steer more than the two controls allow.

### One tap to start, two controls while playing

`2026-12-10` The start screen asks one question (how awake are you) and each
answer starts a session. While playing there is "Not this" and "Sleepier", plus
Stop. No settings screen. Tuning happens through what gets skipped. Revisit when
the feedback log shows a control the user keeps reaching for.

### A local web page served from the laptop

`2026-12-10` The user named laptop, phone and Google speakers and did not pick an
interface. A page served by a small local server works on the laptop and, with
`--lan`, on a phone in bed, with one codebase. Chosen over a native app (far more
work for the same first version) and a CLI (useless from bed). The server binds to
127.0.0.1 unless `--lan` is passed, because it has no authentication.

### The page runs the session; the server only plans and remembers

`2026-12-10` The server returns the whole plan up front and the page plays it on
its own clock. If the laptop sleeps mid-session, anything streaming from the
Internet Archive keeps going on the phone. Chosen over server-driven playback.
Revisit when casting lands, since a cast session needs a controller that stays
awake.

### Python standard library on the server, vanilla JavaScript on the page

`2026-12-10` No runtime dependencies and no build step. The logic worth testing
(planning, history, upstream parsing) is in Python where the gate can see it, and
the page is kept thin. Development tools are ruff, mypy and pytest through `uv`.
Revisit if the page grows enough logic to need its own tests.

### Content comes from sources that need no account

`2026-12-10` Internet Archive collections (Prelinger films, classic cartoons,
LibriVox audiobooks, old-time radio), the SomaFM Drone Zone stream, and brown noise
generated locally. This gives a working product on first run with no keys, logins
or cost. Revisit as the user's own subscriptions and files get added.

### Every audio stage ends in locally generated brown noise

`2026-12-10` If the network or an upstream is down, the session still runs. The
planner appends the noise item to every dimmed stage and tests enforce it.

### The audiobook is a serial that resumes two minutes back

`2026-12-10` One book continues night after night. Progress saved while the user
was asleep overshoots, so the next session starts 120 seconds before the saved
position. "Not this" on a chapter drops the whole book.

### The hosted version is a TypeScript Worker beside the Python server

`2026-12-11` The user asked for Somnus to run on Cloudflare behind Cloudflare
Access, and left the language open. It is TypeScript. Cloudflare's Python
Workers would have kept more of the existing code, but their documentation
left the free plan, limits and static file serving unstated, `threading` does
not function there, and outbound requests go through JavaScript's `fetch`, so
the planner and sources needed rewriting as async code either way. The work
that follows (sign-in, linked accounts, provider SDKs) is best supported in
JavaScript, and the Workers test runner runs TypeScript tests inside the real
runtime with a local D1. The Python server stays, and both are kept in step,
until the hosted one has had real use. Revisit if keeping two implementations
in step costs more than finishing the move.

### Hosted state is in D1, keyed by user from the first migration

`2026-12-11` Chosen over Workers KV, which is eventually consistent: a
bookmark written by one request may not be visible to the next, and the page
reports progress every 15 seconds. Every row carries a user id although there
is one user today, so adding sign-in later needs no data migration.

### The Worker checks the Access token itself and is closed by default

`2026-12-11` Cloudflare Access in front of the hostname would be enough if the
Worker could only be reached through it. Checking the signed token in the
Worker as well means a misrouted or misconfigured deployment serves no API
instead of an open one. The unauthenticated mode for local development is
ignored on any hostname but localhost.

### The Worker remembers no plans; the page says what an item belongs to

`2026-12-11` The Python server looks a reported item up in the last plan it
made. A Worker has no memory between requests, and storing every plan would be
a write per session for something the page already holds. Reports now carry
the item's group and chapter. A caller can only affect their own history, so
trusting those fields costs nothing.

### One copy of the page, copied into the Worker at build time

`2026-12-11` `worker/public/` is build output made from `somnus/static/`.
Chosen over moving the page or keeping two copies, so the two servers cannot
drift apart on what the browser runs.

### Hosted on the workers.dev hostname, open to account members only

`2026-12-11` The site is at `somnus.vhata.workers.dev`, with Access applied
to all traffic and the built-in "Cloudflare account members" policy. Chosen
over a custom domain and a per-email policy because it needed nothing beyond
the Worker's own settings page, and the account has one member. Revisit when
the site opens to the public (`anonymous-public-mode`), or when a second
person joins the account. Going public needs Access lifted from the page,
`/noise.wav`, `/api/profiles` and the plan request, and a read-only path
through the Worker's own check for callers with no token.

## Deferred

Deliberately not being built. Not a backlog: these have been considered and set
aside. Moving one out of this list is a decision in itself.

- **Comics** — the Internet Archive's comics collections are mostly uploads of
  in-copyright books. Revisit with a source that is clearly public domain.
- **Shorts feeds (YouTube Shorts, TikTok, Instagram)** — built to keep people
  scrolling, which is the opposite of the goal, and they have no usable embed
  without accounts. Revisit only if the user asks for them by name.
- **Paid or account-bound services (Spotify, Audible, Netflix)** — need
  credentials and per-service integration. Revisit when the user says which ones
  they have and want. Amended 2026-12-11: the user decided to host Somnus
  publicly with optional sign-in and linked accounts, so YouTube and Spotify
  linking moved to `TODO.md` as `login-and-sync`, `linked-youtube` and
  `linked-spotify`. Audible and Netflix stay deferred, because no public API or
  web playback is known for them.
- **Recommendations learned from history** — history is only used to avoid
  repeats and skipped items. Revisit after there are enough nights of data to
  learn from.

## Open

Genuinely unsettled, and not an agent's call.

None yet.
