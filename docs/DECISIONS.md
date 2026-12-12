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
