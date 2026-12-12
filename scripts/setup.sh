#!/usr/bin/env bash
# Prepare this worktree: install dependencies from the lockfile into
# .venv/ and point git at the tracked hooks in .githooks/. Idempotent; run
# after cloning, creating a worktree, or changing the hooks.
set -euo pipefail
cd "$(dirname "$0")/.."

uv sync --locked

# core.hooksPath is stored in the shared repository config, so one run
# covers every worktree. The path is relative to each worktree's root.
git config core.hooksPath .githooks

echo "setup: done. Run 'bash scripts/check.sh' to verify the baseline."
