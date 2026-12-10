"""Command line: `somnus` serves the page, `somnus plan` prints a plan."""

from __future__ import annotations

import argparse
import logging
import os
import socket
import webbrowser
from pathlib import Path
from random import Random

from somnus.archive import Archive
from somnus.planner import PROFILES, Plan, build_plan
from somnus.server import App, make_server
from somnus.sources import default_catalog
from somnus.state import State

DEFAULT_PORT = 8765


def home_dir() -> Path:
    override = os.environ.get("SOMNUS_HOME")
    return Path(override) if override else Path.home() / ".local" / "state" / "somnus"


def lan_address() -> str | None:
    """This machine's address on the local network, if it has one."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))  # Sends nothing; only picks a route.
            return str(probe.getsockname()[0])
        except OSError:
            return None


def format_plan(plan: Plan) -> str:
    lines = []
    for stage in plan.stages:
        lines.append(f"{stage.label} ({stage.minutes} min)")
        for item in stage.queue:
            length = f"{item.duration_s / 60:.0f} min" if item.duration_s else "open-ended"
            start = f", from {item.start_s / 60:.0f} min" if item.start_s else ""
            lines.append(f"  [{item.source}] {item.title} ({length}{start})")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="somnus", description=__doc__)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument(
        "--lan",
        action="store_true",
        help="listen on the local network so a phone can connect (no authentication)",
    )
    parser.add_argument("--no-open", action="store_true", help="do not open a browser")
    parser.add_argument("--verbose", action="store_true")
    commands = parser.add_subparsers(dest="command")
    plan_parser = commands.add_parser("plan", help="print a plan without playing or saving")
    plan_parser.add_argument("buzz", nargs="?", default="buzzy", choices=sorted(PROFILES))
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.WARNING)

    home = home_dir()
    catalog = default_catalog(Archive(cache_dir=home / "cache"))

    if args.command == "plan":
        state = State(home / "state.json", persist=False)
        print(format_plan(build_plan(args.buzz, catalog, state, Random())))
        return 0

    app = App(catalog, State(home / "state.json"))
    server = make_server(app, "0.0.0.0" if args.lan else "127.0.0.1", args.port)
    url = f"http://127.0.0.1:{args.port}/"
    print(f"Somnus is at {url}")
    if args.lan and (address := lan_address()):
        print(f"On your phone: http://{address}:{args.port}/")
    print("Ctrl-C to stop.")
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        server.server_close()
    return 0
