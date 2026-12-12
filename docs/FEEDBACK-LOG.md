# Feedback log

What human reviewers reported, round by round. This is the record for the part of
this project a machine cannot check.

**If you are an agent working here:** read the most recent round before changing
anything it covers. When a round produces findings, open a `TODO.md` entry for each
one and name the round's date in its `Source:` line. When you need something reviewed,
do not stop and wait — write what needs looking at under **Pending review**, open a
`TODO.md` entry blocked on a reviewer, and carry on with Ready for separate work.

## Protocol

The same every round, so rounds can be compared. One round is one night.

1. The reviewer runs `uv run somnus` at their real bedtime, picks the answer that
   matches how they feel, and uses it as intended. No reading the plan first.
2. Nothing is hidden. The reviewer is the user and the point is the real
   experience.
3. The next day they answer, per stage they were awake for:
   - What played, as far as they remember.
   - Did it hold attention too much, too little, or about right? Scale: 1 = kept
     me awake, 3 = about right, 5 = so dull I reached for something else.
   - Anything that jolted them: a volume jump, a bright screen, a hard cut.
   - Roughly which stage they fell asleep in, if they know.
4. The agent compares the answers with the history in the state file (what was
   started, skipped and how far the book got) and records both.

## Pending review

- The whole first version — pacing of the three stages, whether Prelinger films
  and cartoons are the right kind of dull, whether the dimmed screen is dark
  enough, whether the Drift fade is too fast or slow. `first-night-review`
- Playback on a phone with the screen locked. `phone-playback`

## Rounds

No review rounds yet.

Format for a round:

```
### <YYYY-MM-DD>: <reviewer>

<Conditions: which answer they picked, which device, anything that went wrong.>

| Stage | What played | Attention (1-5) | Jolts | Their words | Notes |
|---|---|---|---|---|---|

**Overall:** <their summary, verbatim where possible.>

**Findings raised:** <TODO.md ids opened from this round.>

**Changes made as a result:** <file: old -> new, and why. "None" is legitimate.>
```
