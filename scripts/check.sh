#!/usr/bin/env bash
# The gate: run every mechanical check in order, cheapest first, and stop
# at the first failure, naming the gate. Agents, the pre-push hook and CI
# all run this one script. See docs/QUALITY.md.
set -euo pipefail
cd "$(dirname "$0")/.."

gate() {
  # gate NAME COMMAND...: run one check and stop the run if it fails.
  local name="$1"; shift
  echo "==> $name"
  if ! "$@"; then
    echo "check: gate '$name' failed ($*)" >&2
    exit 1
  fi
}

gate format uv run ruff format --check .
gate lint uv run ruff check .
gate types uv run mypy
gate page-syntax node --check somnus/static/app.js
# pytest exits 5 when it collects no tests, so an empty run fails here.
gate tests uv run pytest -q
gate queues bash docket/scripts/check-queues.sh --strict
gate links bash docket/scripts/check-links.sh
echo "check: all gates passed"
