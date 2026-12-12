<!-- docket:begin -->

## Docket

This project is run with docket. Read [docket/CONTRACT.md](docket/CONTRACT.md) before any work; it is the authoritative workflow, and this section records only this project's settings. The installer keeps this section current: the text above the list is rewritten on every run, the list keeps the values this project has set, and the section may sit anywhere in this file.

- Queue areas: <`[AREA]`, `[AREA]`, `[TOOLING]`, `[DOCS]`>.
- Concurrency cap: <N heavy builds or runs at once | none>.
- Merging and releases: <the user merges unless delegated in the turn | standing delegation>.
- Optional pieces in force: <review ledger | roadmap queue | stacked PRs | scheduled validation of main | all | none>; name what is in force and what is deferred.
- Environment: <rules such as "the user runs the dev server">.

<!-- docket:end -->

## Start here

Read `docs/STARTUP.md` before asking setup questions or treating placeholders as
requirements. Complete the scaffold from the user's product brief and the
repository, then continue the requested work. This is the repository's local
workflow; coordinating work or review does not require another workflow package.

## This project: Somnus

Somnus is a wind-down player for one person at bedtime: tired, mind still busy,
wanting to be led to sleep without making choices. One tap says how awake they
are, and a local web page plays a sequence that steps down in stimulation: short
old films and cartoons, then a serial audiobook on a black screen, then ambient
sound fading to silence. A small Python server on the user's laptop plans each
session and remembers history; the page plays it on the laptop or on a phone on
the same network. Content comes from the Internet Archive and SomaFM, with
locally generated brown noise as the fallback.

Read these first:

- `docs/CHECK-GATE.md` — what the gate runs and what it cannot see.
- `TODO.md` — open work, and what blocks each item. Before you stop to ask a
  question, check whether it belongs here instead: write the entry with its
  `Blocked by:` line and carry on with something in **Ready**.
- `docs/ARCHITECTURE.md` — the layout and every contract between the parts. Read it
  before changing a seam, and update it in the same commit that changes one.
- `docs/DECISIONS.md` — what was decided and what was deliberately left out. Check the
  **Deferred** list before building something that was not asked for, and the
  **Open** list before asking a question that may already be settled.
- `docs/FEEDBACK-LOG.md` — what human reviewers reported, in rows. Add results here
  rather than leaving them in conversation, and read the last entry before changing
  anything it covers.

### Working agreements

- **Make reversible choices and proceed.** Use the brief, existing conventions and
  the simplest useful design. If the user says they do not know which interface or
  approach they want, that choice is delegated: choose, state the reason, record
  it, and build. Do not turn it into a preference questionnaire or confirmation.
- **Ask only for a fact or authority you need to proceed correctly.** First inspect
  the repository and available evidence. An unknown preference with a reasonable,
  reversible default is not a blocker. Record a real blocker in `TODO.md` and
  continue independent work.
- **Local implementation, checks and commits are authorized by the task.** Follow
  existing repository rules. Publishing, deploying, merging into an existing main
  branch, spending money and destructive operations need explicit authorization
  unless already granted. User instructions override these defaults.
- **The gate is `make check`.** It must pass before every commit. It runs ruff
  (format and lint), mypy, a syntax check of the page script and pytest; see
  `docs/CHECK-GATE.md`.
- **Evidence before claims.** Run the check and read its output before saying
  something works. Say plainly what was not verified, especially anything that
  happens in a browser or a speaker: whether playback starts, how the page looks in
  the dark, how the fade sounds, and whether any of it helps someone fall asleep.
  The gate sees none of that.
- **Never make sound on the user's devices to test something.** Sessions are run
  at night with people asleep nearby. Use a headless, muted browser, and leave
  speakers and phones to the user.
- **Tests with behaviour changes; test-first for bug fixes.** Python behaviour gets
  pytest tests alongside it. Tests use the recorded responses in
  `tests/fixtures/` and never touch the network. Keep logic out of the page so it
  stays testable.
- **Commit before moving on.** For work spanning several independently checkable
  changes, briefly identify intended commit boundaries before implementation.
  Include related tests and documentation in each change; keep unrelated changes
  in separate commits. Once a change passes its applicable checks, inspect the
  diff and commit it before starting the next independent change. Continue working
  after committing; do not accumulate completed changes until the entire task is
  finished. Keep necessary dependencies together so intermediate commits work;
  a small task may need only one commit. Honor explicit instructions to defer
  committing.
- **Commits:** use the project's configured author identity and existing message
  conventions. Do not invent an author or add agent attribution.
- **Nothing that needs a choice at bedtime.** A feature that adds a setting, a
  picker or a login to the nightly path needs a reason recorded in
  `docs/DECISIONS.md`. Tuning belongs in what gets skipped, or in daytime
  configuration.

### Keeping this current

When you learn something that cost you more than a few minutes to work out — a
workaround, a platform quirk, an assumption that turned out wrong — write it into
this file before you finish, under the heading it belongs to. The next session
starts where you stopped, not where you started.

### What we know about the upstreams

- **Internet Archive file metadata is irregular.** `length` is sometimes seconds
  (`"644.28"`) and sometimes clock time (`"65:06"`); `title` can be a list. One
  item usually holds the same audio in several formats, so pick one format and
  stick to it or chapters repeat. `somnus/archive.py` handles all three.
- **SomaFM refuses clients that do not look like browsers.** curl with its own
  user agent gets an empty reply; with a browser user agent it gets `200
  audio/mpeg`. Headless Chrome's default user agent is refused as well, so a
  headless run falls through to brown noise in Drift unless `--user-agent` is
  set. Nobody has yet listened to the stream through the page.

### What we know about checking the page without making a sound

- Run the server on a spare port with `SOMNUS_HOME` pointing at a scratch
  directory, then drive it with headless Chrome: `--headless=new --mute-audio
  --autoplay-policy=no-user-gesture-required --user-data-dir=<scratch>
  --virtual-time-budget=<ms> --dump-dom 'http://127.0.0.1:<port>/?buzz=buzzy&speed=120'`.
  `--screenshot=<file>` in place of `--dump-dom` gives a picture. At `speed=120`
  a "buzzy" session reaches Settle after 5 s, Drift after 12.5 s and the end
  after 22.5 s.
- `--virtual-time-budget` never returns while an endless stream is loading. With
  a browser user agent set, do not let a virtual-time run reach Drift; kill it by
  matching its `--user-data-dir`.
