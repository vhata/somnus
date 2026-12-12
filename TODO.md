# Deferred work

This is the project's staged queue of deferred work, used by people and
coding agents. Looking for something to implement? Start with
[Ready for separate work](#ready-for-separate-work), then follow the
[queue guide](docket/TODO_GUIDE.md#selecting-and-claiming) to check that an
entry is unclaimed. [Needs triage](#needs-triage) holds ideas needing a
decision; [Needs proof of concept](#needs-proof-of-concept) needs an
experiment first; [Waiting](#waiting) holds understood but blocked work.

The repeated headings are slots for stages and priorities (P0 is most
urgent, P3 least; Unprioritized has not been assigned a priority). Empty
headings are intentional: no entries currently occupy that slot. An empty
Ready section means nothing in this queue is ready to pick up yet.
Completed entries are removed; their history remains in git.

Ordinary follow-ups and bugs found during other work live here.
Whole-codebase review findings promoted for separate work live in
[review/BACKLOG.md](review/BACKLOG.md). Follow
[docket/TODO_GUIDE.md](docket/TODO_GUIDE.md) before adding, claiming, moving
or resolving an entry.

## Needs triage

### P0 Critical

### P1 High

### P2 Normal

### P3 Low

### Unprioritized

## Needs proof of concept

### P0 Critical

### P1 High

### P2 Normal

### P3 Low

### Unprioritized

- [CONTENT] `linked-spotify` — **Let a signed-in user link Spotify.**
  - Source: user request, 2026-12-11
  - Starting point: read Spotify's current developer terms before writing any code. In-browser playback is believed to need Premium, and unapproved apps are believed to be limited in user count. Neither has been checked.
  - Depends on: `login-and-sync`

## Waiting

### P0 Critical

### P1 High

### P2 Normal

### P3 Low

### Unprioritized

- [PAGE] `cast-to-speaker` — **Send the audio stages to a Google speaker.** The original brief asks for sessions "played on my google speakers while I lie in bed".
  - Source: first version, 2026-12-10
  - Context: not built in the first version because it cannot be tested without playing sound through the house at night.
  - Starting point: `pychromecast` as an optional dependency, a cast controller in the server that owns the stage clock and the volume fade for cast sessions, and a device choice on the start screen. A cast session needs the laptop awake for the whole session (`caffeinate`), or an endless stream never stops.
  - Second route: once the site is hosted over HTTPS, Chrome's built-in Cast sender can cast from the page itself. Weigh it against the laptop-side `pychromecast` approach before building either.
  - Acceptance: starting a session with a speaker selected plays Settle and Drift on it, fades, and stops. Confirmed by the user on their own speaker.
  - Blocked by: the user being awake and near the speaker for a first test.

- [DOCS] `first-night-review` — **A real night's use, logged.** Nothing here has been used by a person yet.
  - Source: first version, 2026-12-10
  - Starting point: `docs/FEEDBACK-LOG.md`, Pending review.
  - Acceptance: one round recorded in the feedback log, with findings opened here.
  - Blocked by: the user.

- [PAGE] `phone-playback` — **Confirm playback on the user's phone with the screen locked.** Phone browsers restrict autoplay, throttle timers when locked, and iOS ignores volume changes made by a page, which would turn the Drift fade into a hard stop.
  - Source: first version, 2026-12-10
  - Context: none of this has been tried on a real phone.
  - Starting point: `uv run somnus --lan`, open the printed address on the phone. The stage clock and fade are in `tick()` in `somnus/static/app.js`.
  - Acceptance: a "Nearly gone" session runs to the end on the phone with the screen locked, and what happens to the fade is recorded.
  - Blocked by: the user's phone.

- [HOSTING] `anonymous-public-mode` — **Open the hosted site to everyone, read-only on the server.** Anyone gets a session and can skip stages. "Not this" and the audiobook bookmark live in the visitor's own browser and are sent with the plan request, so nothing is written to shared storage.
  - Source: user request, 2026-12-11
  - Notes: this is the change that makes the site public, so SomaFM's and the Internet Archive's terms need reading first.
  - Starting point: `worker/src/access.ts` (a read-only path for callers with no token) and the scope of the Access application, which today covers all traffic.
  - Depends on: `hosted-first-session`

- [HOSTING] `login-and-sync` — **Sign in (Google or GitHub first) to keep rejections, history and the bookmark on the server and share them across devices.** Without an account they stay in one browser.
  - Source: user request, 2026-12-11
  - Notes: storing tokens means a privacy policy.
  - Depends on: `anonymous-public-mode`

- [CONTENT] `linked-youtube` — **Let a signed-in user link YouTube so their own playlists can feed the stages.** Embedding and controlling playback needs no link. Linking only adds the user's playlists and subscriptions, and it needs Google's review of the scopes.
  - Source: user request, 2026-12-11
  - Depends on: `login-and-sync`

- [HOSTING] `hosted-first-session` — **Run one real session on the hosted site and record what happened.** The deployment was checked only as far as the start screen's request, so planning, history writes and CPU time on Cloudflare are still unproven.
  - Source: branch todo/deploy-behind-access, 2026-12-11
  - Starting point: open https://somnus.vhata.workers.dev, log in, tap a button. Then `npx wrangler d1 execute somnus --remote --command "SELECT * FROM serial"` in `worker/`, and the Worker's logs in the dashboard for CPU time or limit errors on `/api/session`.
  - Acceptance: a plan came back and played, rows exist in `seen` and `serial` under the user's email, and the CPU time of the plan request is written into `docs/ARCHITECTURE.md` in place of "unmeasured". If plans hit the CPU limit, a new entry says so.
  - Blocked by: the user using it. Never start a session on the user's behalf; it plays sound.

- [SERVER] `retire-python-server` — **Remove the local Python server once the hosted Worker has had real use.**
  - Source: user request, 2026-12-11
  - Blocked by: the hosted version having been used for at least one night and the user saying so.

## Ready for separate work

### P0 Critical

### P1 High

### P2 Normal

### P3 Low

### Unprioritized

- [CONTENT] `own-library` — **Let the user add their own items.** The brief lists far more media than the built-in sources cover.
  - Source: first version, 2026-12-10
  - Context: a `library.toml` in the state directory with entries of URL or local file path, kind and stage would let the user's own audiobooks, playlists and video links join the queues.
  - Starting point: a new `Source` in `somnus/sources.py`, registered in `default_catalog`. Local files need a route in `somnus/server.py` that serves them with Range support (see `parse_range`).
  - Acceptance: an item listed in the file shows up in the right stage, can be skipped like any other, and a missing or malformed file does not break the session.

- [CONTENT] `breathing-pacer` — **A paced-breathing lead-in to Drift.** The brief mentions guided meditations, and a slow audible pacer for the first few minutes of Drift needs no upstream.
  - Source: first version, 2026-12-10
  - Starting point: `somnus/noise.py` for generating the audio, `STAGES` in `somnus/planner.py` for where it goes.
  - Acceptance: Drift opens with the pacer, offline, with the same render checks as the noise (no clipping, level within a band).

- [SERVER] `lid-closed` — **Work out what happens when the laptop lid closes mid-session.** The dark screen suggests closing the lid, and playback on the laptop itself stops when it sleeps.
  - Source: first version, 2026-12-10
  - Context: the page is designed to keep playing remote media on a phone if the server goes away.
  - Starting point: `caffeinate -s` from `somnus/cli.py` while a session is active, and a note on the dimmed screen.
  - Acceptance: documented behaviour, and either the session survives or the page says plainly to leave the lid open.

- [TOOLING] `gate-covers-worker` — **Run the Worker's own checks (`npm run check` in `worker/`) from `scripts/check.sh` and CI.** Until then the gate sees only the Python server and the page script.
  - Source: user request, 2026-12-11
