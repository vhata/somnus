# Somnus

A wind-down player for the end of the night, when you are tired but your head is
still going. You tell it how awake you are with one tap. It plays a sequence that
steps down in stimulation until there is nothing left to listen to.

1. **Burn off.** Something mildly absorbing to look at: mid-century industrial and
   educational films, old cartoons. Warm-tinted and dimmed.
2. **Settle.** The screen goes black. A serial audiobook picks up a couple of
   minutes before where you left it last night, with old radio drama as the
   alternative.
3. **Drift.** Ambient sound that fades over the length of the stage, then stops.

"Wired" runs all three over about an hour. "Nearly gone" skips straight to the
audio and runs half an hour. There are two controls while it plays: **Not this**
(never offer this again, play something else) and **Sleepier** (jump to the next
stage).

Films, cartoons, audiobooks and radio come from the Internet Archive (Prelinger
Archives, LibriVox and the Old Time Radio collections), which needs no account.
The ambient stream is SomaFM's Drone Zone. If the network is down, the audio
stages fall back to brown noise generated locally.

## Running it

Needs Python 3.11+ and [uv](https://docs.astral.sh/uv/).

```sh
uv run somnus          # serves http://127.0.0.1:8765 and opens it
uv run somnus --lan    # also reachable from a phone on the same network
uv run somnus plan buzzy   # print tonight's plan without playing anything
```

`http://127.0.0.1:8765/?buzz=buzzy` starts a session without the start screen,
which makes a useful bookmark.

It is a small Python server (standard library only) and a single web page. History
and the audiobook position live in `~/.local/state/somnus`, or `$SOMNUS_HOME`.

## Hosting it

`worker/` holds the same thing as a Cloudflare Worker, with history in a D1
database and Cloudflare Access in front, so a phone can use it without the
laptop. It is deployed for one person at `somnus.vhata.workers.dev`;
`worker/README.md` describes the deployment.

## Development

`make check` runs formatting, lint, types and tests for the Python server, and
`npm run check` in `worker/` does the same for the Worker. See `AGENTS.md` and `docs/`
for the working agreements, architecture and decisions.

Built with Claude Code.
