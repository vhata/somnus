# When the gate cannot see everything

The variable that matters across projects is not which language you are writing. It
is **how much of "did this work" a machine can observe.**

A parser either produces the right tree or it does not, and a test can say which. A
soundscape, a chart, a landing page, a generated summary — a test can say it ran
without crashing, and nothing more. The gate is still worth having in both cases,
but in the second case it is not an oracle, and treating it as one is how an agent
ends up confidently shipping something ugly.

## Which kind of work is this

Ask: **if the output were subtly wrong, would the gate go red?**

- Yes, reliably → high observability. Libraries, CLIs, APIs, parsers, data
  pipelines, infrastructure. The gate is the oracle. Part 1 is most of what you need.
- No, it would stay green → low observability. Graphical and audio work, visual
  design, games, prose and documentation, anything whose quality is a judgement.
  You need the two extra structures below.

Most real projects are a mix: a server that is fully checkable behind a UI that is
not. The useful discipline is drawing that line explicitly in part 4, so the agent
knows which half it can sign off on alone.

## Structure 1 — a proxy check for the mechanical half

You usually cannot test whether a thing is *good*. You can almost always test
whether it is *broken*, and that is worth a surprising amount.

- **Visual.** Render headless, fail on any console error or unhandled rejection.
  Screenshot diffs against a committed baseline catch unintended change even when
  nobody can say whether the baseline was pretty.
- **Audio.** Render offline rather than in real time, then assert on the numbers:
  no `NaN`, peak below clipping, RMS within a band. This is also how you prove a
  refactor did not change the output: render before and after, and require them to
  agree to a tolerance far tighter than any listener could have judged.
- **Generated prose or LLM output.** Assert the shape, not the taste: required
  sections present, length in range, no placeholder text, links resolve.
- **Games and simulations.** Run headless for N ticks, assert invariants hold and
  nothing panics.

None of this says the output is good. All of it says the output is not broken, which
is the half the agent can and should own.

## Structure 2 — name the blind spot out loud

In part 4, in the agreements:

> Evidence before claims. Run the check and read its output before saying something
> works. Say plainly what was not verified, especially how it looks — nothing here
> has been seen by a person yet.

Without that line an agent will bridge the gap with confident prose, because the gate
was green and green reads like done. With it, you get an accurate handover and a
clean list of what needs eyes.

## Structure 3 — a route for the judgement to come back

This is part 6, and it is the one nobody thinks to build.

Human judgement that arrives as conversation evaporates. The same note gets given
twice, the agent cannot act on it in a later session, and every round of feedback
becomes an interruption rather than an input. A fixed-format log turns it into data
the repo carries: rows, a repeatable protocol, and a blank template waiting for the
next round.

The payoff is not tidiness. It is that work blocked on a human stops blocking the
*session*. Log the finding, open a `TODO.md` entry with `Blocked by: needs a
reviewer`, and carry on with Ready for separate work.

## Cheap first move

Before building any of it, write one sentence in part 4 naming what a machine cannot
check here. Half the value is in having said it.
