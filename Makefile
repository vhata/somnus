.PHONY: check format run

# The gate. Cheap checks first; any failure stops the run with a nonzero exit.
check:
	uv run ruff format --check .
	uv run ruff check .
	uv run mypy
	node --check somnus/static/app.js
	uv run pytest -q

format:
	uv run ruff format .
	uv run ruff check --fix .

run:
	uv run somnus
