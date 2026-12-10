# Open work

Follow-ups, bugs and deferred pieces found during other work.

Each entry has an id, what it is, a starting point, and what finished looks like.
Entries that cannot be started yet carry a `Blocked by:` line naming what would
unblock them.

**If you are an agent working here:** before you stop to ask a question, check
whether it belongs in this file instead. Write the entry with its `Blocked by:`
line, then pick something from **Ready** and carry on. Move an entry to Ready the
moment nothing blocks it. Delete it when it lands, naming the id in the commit
message.

## Blocked

- `cast-to-speaker`: **Send the audio stages to a Google speaker.**
  - Context: 2026-12-10, from the original brief ("played on my google speakers
    while I lie in bed"). Not built in the first version because it cannot be
    tested without playing sound through the house at night.
  - Starting point: `pychromecast` as an optional dependency, a cast controller
    in the server that owns the stage clock and the volume fade for cast sessions,
    and a device choice on the start screen. A cast session needs the laptop awake
    for the whole session (`caffeinate`), or an endless stream never stops.
  - Acceptance: starting a session with a speaker selected plays Settle and Drift
    on it, fades, and stops. Confirmed by the user on their own speaker.
  - Blocked by: the user being awake and near the speaker for a first test.

- `first-night-review`: **A real night's use, logged.**
  - Context: 2026-12-10. Nothing here has been used by a person yet.
  - Starting point: `docs/FEEDBACK-LOG.md`, Pending review.
  - Acceptance: one round recorded in the feedback log, with findings opened here.
  - Blocked by: the user.

- `phone-playback`: **Confirm playback on the user's phone with the screen locked.**
  - Context: 2026-12-10. Phone browsers restrict autoplay, throttle timers when
    locked, and iOS ignores volume changes made by a page, which would turn the
    Drift fade into a hard stop. None of this has been tried on a real phone.
  - Starting point: `uv run somnus --lan`, open the printed address on the phone.
    The stage clock and fade are in `tick()` in `somnus/static/app.js`.
  - Acceptance: a "Nearly gone" session runs to the end on the phone with the
    screen locked, and what happens to the fade is recorded.
  - Blocked by: the user's phone.

## Ready

- `own-library`: **Let the user add their own items.**
  - Context: 2026-12-10. The brief lists far more media than the built-in sources
    cover. A `library.toml` in the state directory with entries of URL or local
    file path, kind and stage would let the user's own audiobooks, playlists and
    video links join the queues.
  - Starting point: a new `Source` in `somnus/sources.py`, registered in
    `default_catalog`. Local files need a route in `somnus/server.py` that
    serves them with Range support (see `parse_range`).
  - Acceptance: an item listed in the file shows up in the right stage, can be
    skipped like any other, and a missing or malformed file does not break the
    session.

- `breathing-pacer`: **A paced-breathing lead-in to Drift.**
  - Context: 2026-12-10. The brief mentions guided meditations. A slow audible
    pacer for the first few minutes of Drift needs no upstream.
  - Starting point: `somnus/noise.py` for generating the audio, `STAGES` in
    `somnus/planner.py` for where it goes.
  - Acceptance: Drift opens with the pacer, offline, with the same render checks
    as the noise (no clipping, level within a band).

- `lid-closed`: **Work out what happens when the laptop lid closes mid-session.**
  - Context: 2026-12-10. The page is designed to keep playing remote media on a
    phone if the server goes away, but playback on the laptop itself stops when
    it sleeps. The dark screen suggests closing the lid.
  - Starting point: `caffeinate -s` from `somnus/cli.py` while a session is
    active, and a note on the dimmed screen.
  - Acceptance: documented behaviour, and either the session survives or the page
    says plainly to leave the lid open.
