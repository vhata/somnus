# The check gate

The gate is `make check`. It must pass before every commit.

The stack is Python (standard library only at runtime) with a vanilla JavaScript
page, managed with `uv`. The reasons are in `docs/DECISIONS.md`.

## What it runs, in order

1. `uv run ruff format --check .` — formatting.
2. `uv run ruff check .` — lint.
3. `uv run mypy` — strict type checking of the `somnus` package.
4. `node --check somnus/static/app.js` — the page script parses.
5. `uv run pytest -q` — the tests.

Each step stops the run with a nonzero exit if it fails. `make format` applies
the formatter and the safe lint fixes.

`uv` creates and owns `.venv/` inside the project. Do not install the development
tools anywhere else.

## What it covers

Everything in Python: the Internet Archive client, the sources, the planner, the
state file, the noise generator, the HTTP routes and the event handling. Tests run
against recorded Internet Archive responses in `tests/fixtures/` and never touch
the network.

## What it cannot see

- **The page in a browser.** `node --check` only proves `app.js` parses. Whether
  playback starts, stages change over and the fade works is checked by hand or by a
  headless run, and how it looks and feels at 1am is a human judgement. Record
  those in `docs/FEEDBACK-LOG.md`.
- **Whether the content is any good for falling asleep.** No test can say.
- **Live upstreams.** The Internet Archive and SomaFM may change or be down. The
  tests prove the fallbacks, not the upstreams.
