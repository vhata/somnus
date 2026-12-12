.PHONY: check format run

# The gate lives in scripts/check.sh; this target is an alias for it.
check:
	bash scripts/check.sh

format:
	uv run ruff format .
	uv run ruff check --fix .

run:
	uv run somnus
