# Quality and validation

Read when changing code or preparing a change. This document describes
the gates as they exist now; history and rationale for past changes live
in `docs/DECISIONS.md` and git.

The stack is Python (standard library only at runtime) with a vanilla
JavaScript page, managed with `uv`. The reasons are in
`docs/DECISIONS.md`.

## What quality means here

- Everything in Python is checked by the gate: the Internet Archive
  client, the sources, the planner, the state file, the noise generator,
  the HTTP routes and the event handling. Logic stays out of the page so
  that it stays testable.
- Tests run against recorded Internet Archive responses in
  `tests/fixtures/` and never touch the network.
- Nothing is tested by making sound on the user's devices. Page checks
  use a muted headless browser; see "What we know about checking the
  page without making a sound" in [AGENTS.md](../AGENTS.md).
- Some things stay manual, listed under
  [What the gate cannot see](#what-the-gate-cannot-see).

## Review mode

Hosted pull requests. The remote is GitHub (`vhata/somnus`, public).
Work goes up as a draft PR from a branch, the CI checks below run on it,
and an independent review is recorded in a PR comment headed
`## Review`. The user merges unless they delegate it in the turn; see
the Docket section of [AGENTS.md](../AGENTS.md) and
[docket/CONTRACT.md](../docket/CONTRACT.md#review-mode).

## Gates

The gate is `bash scripts/check.sh`. `make check` is an alias for it.
Agents, the pre-push hook and CI all run that one script. It runs these
steps in order, cheapest first, and stops at the first failure with a
nonzero exit, naming the step:

| Step | Command | What it checks |
| --- | --- | --- |
| format | `uv run ruff format --check .` | Formatting |
| lint | `uv run ruff check .` | Lint |
| types | `uv run mypy` | Strict type checking of the `somnus` package |
| page-syntax | `node --check somnus/static/app.js` | The page script parses |
| tests | `uv run pytest -q` | The tests; an empty run fails |
| queues | `bash docket/scripts/check-queues.sh --strict` | `TODO.md` and `review/BACKLOG.md` structure |
| links | `bash docket/scripts/check-links.sh` | Relative Markdown links and anchors |

Where each check runs:

| Check | Pre-commit | Pre-push | CI on PR | CI on main |
| --- | --- | --- | --- | --- |
| format, lint, page-syntax, queues | yes | yes | yes | yes |
| types, tests, links | | yes | yes | yes |
| `docket/scripts/ci.sh` (queues, links, PR markers against the queues) | | | yes | yes, without the PR markers |

`make format` applies the formatter and the safe lint fixes.

Hooks are plain scripts in the tracked `.githooks/` directory, with no
hook manager. `bash scripts/setup.sh` installs them by setting
`core.hooksPath` to `.githooks`, and runs `uv sync --locked`. The
setting lives in the shared repository config, so one run covers every
worktree of a clone. Pre-commit checks the working tree and never
rewrites a file. Measured pre-commit time: about 0.2 s warm (three runs
on the 2026-12-11 tree, on the user's laptop). Pre-push runs the whole
gate. Bypassing a hook is for a broken toolchain only; state the bypass
and the equivalent checks in the change description.

`uv` creates and owns `.venv/` inside the project. Do not install the
development tools anywhere else.

Toolchain pins: `uv.lock` pins the development tools. Python is
constrained only by `requires-python` in `pyproject.toml`, and no file
pins Node, which is used only for `node --check`. CI takes the current
LTS Node. Bumping a pin is its own reviewed change.

## What the gate cannot see

- **The page in a browser.** `node --check` only proves `app.js` parses.
  Whether playback starts, stages change over and the fade works is
  checked by hand or by a headless run, and how it looks and feels at
  1am is a human judgement. Record those in `docs/FEEDBACK-LOG.md`.
- **Whether the content is any good for falling asleep.** No test can
  say.
- **Live upstreams.** The Internet Archive and SomaFM may change or be
  down. The tests prove the fallbacks, not the upstreams.

## Test policy

- Python behaviour changes get pytest tests alongside them. Bug fixes
  get a failing test first.
- Tests use the recorded responses in `tests/fixtures/` and never touch
  the network.
- Changes to the page (`somnus/static/`) have no automated tests. Verify
  them with a muted headless run and say in the change description what
  was and was not seen.
- An empty suite is a failed gate: pytest exits 5 when it collects
  nothing, and `scripts/check.sh` treats that as a failure. Skipped
  tests are not enforced by the gate. `docket/CONTRACT.md` asks that
  they be reported with the change, and pytest's summary line shows
  them. There is no coverage gate.
- No automatic retries. A flaky test is filed in `TODO.md` with its
  evidence and fixed or quarantined by name.

## Review inputs

Read by `docket/CODE_REVIEW_GUIDE.md`, which links this section by its
heading, so keep the heading as it is; a codebase review runs and
records exactly what is listed here.

- Focus areas: the boundaries under [What quality means
  here](#what-quality-means-here) and the layout and contracts in
  [docs/ARCHITECTURE.md](ARCHITECTURE.md).
- Baseline commands beyond `bash scripts/check.sh`: none. There is no
  browser, smoke or packaging suite.
- Drift checks for an incremental review: the CLI flags and page
  controls described in `README.md` and `docs/ARCHITECTURE.md` against
  the code; this document against `scripts/check.sh`, `.githooks/` and
  `.github/workflows/ci.yml`; the "What we know about" sections of
  `AGENTS.md` against current behaviour; the count of `# noqa` and
  `# type: ignore` comments under `somnus` and `tests`.
- Source paths: `somnus tests`, as in
  `bash docket/scripts/review-due.sh --paths "somnus tests"`.
- Expected tracked files: `.py`, `.md`, `.sh`, `.js`, `.html`, `.css`,
  `.json` (test fixtures), `.yml` (workflows), `.toml`, `uv.lock`,
  `Makefile`, `LICENSE`, `.gitignore`, `docket/VERSION` and the
  extensionless hooks in `.githooks/`, so a review can read
  `git ls-files` for committed strays.

The review ledger in `review/` is installed and empty. No codebase
review has been recorded; the first one is run when the user asks for
it.

## CI

`.github/workflows/ci.yml` runs on pull requests and on pushes to
`main`. Jobs:

- `check`: installs `uv` and Node, runs `bash scripts/setup.sh`, then
  `bash scripts/check.sh`.
- `workflow` (shown as "Queue and PR hygiene"): one call to
  `bash docket/scripts/ci.sh`. On pull requests its marker check
  compares the queues at the base branch tip with the checked-out merge
  commit.

Superseded runs are cancelled on PR branches only, never on `main`. No
failure evidence is uploaded, because no step writes any; the job log is
the record.

## Scheduled validation of main

Deferred, and recorded as such in the Docket section of `AGENTS.md`.
There is no `main-validation.yml`: the project has no extended checks
beyond `scripts/check.sh`, which already runs on every push to `main`. A
red `main` from the push run is reverted or filed as a P1 (P0 if
release-blocking) the same day.

## Branch protection (as found on 2026-12-11)

None is configured. `main` has no protection rule and the repository has
no rulesets, so no check is required before a merge and nothing on
GitHub blocks a direct push. The repository allows merge commits, rebase
merges and squash merges, and a squash takes its message from the commit
messages by default. The workflow in `docket/CONTRACT.md` squash-lands
with the PR title and description as the commit message, so the person
merging sets those by hand until the repository settings change.
Changing protection or merge settings is the user's decision.

## Change evidence

Every change description lists actual commands and results, a
reproducible behaviour scenario, and anything not checked. Independent
review lives separately in a PR comment. See
[docket/CODE_REVIEW_GUIDE.md](../docket/CODE_REVIEW_GUIDE.md).
