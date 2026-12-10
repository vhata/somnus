# Start from the product brief

This procedure is part of the installed repository instructions. Complete the
scaffold as part of the first task; the user should only need to describe what
they want to build. Explicit user instructions and existing project rules take
precedence. On later tasks, check what is already complete and continue from there.

## Inspect and choose

Read the resident instructions and the installed documents it points to. The usual
satellites are `TODO.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` and
`docs/FEEDBACK-LOG.md`. Use only those actually installed. Part 1 supplies
`docs/CHECK-GATE.md` and `docs/OBSERVABILITY.md` when selected.

`.scaffold/` is ignored local metadata and may be absent in a clone. If its manifest
exists, read it as data, never source it as a shell script. Required instructions
live in the resident file and tracked `docs/` files; a missing manifest is not a
blocker or a reason to ask the user to recreate it.

Infer the project name from the brief or directory. Inspect existing files, Git
status, the index, history and available tools. The installer has preserved existing
licensing or created a root `LICENSE`. Preserve the actual license files, names,
text and attribution, including alternatives such as `COPYING` or `LICENSES/`.
Do not generate another license or ask the user to confirm a choice already applied.

An unborn branch is normal: use `git rev-parse --verify HEAD` to test for a first
commit before reading the log. Check that the Git top level is this project, not
an ancestor directory. Initialize a local repository here if the new project has
none and its work calls for version control; never commit it into an enclosing
repository by accident.

Make reversible product and implementation decisions from the brief. For example,
"I do not know whether this should be a CLI, website or desktop app; make it
friendly" delegates the interface choice. Choose a suitable first version, explain
it in one sentence, record the assumption and continue. Do not ask the user to
choose again. Use these files and existing project rules to coordinate work and
independent review; a separate workflow package is unnecessary.

Ask only when missing information or authority prevents correct progress and no
reasonable reversible assumption resolves it. A missing credential or permission
to publish can be a real blocker. Record blocked work and continue what can be done
locally.

## Complete the scaffold

Replace editorial placeholders in active project documents with information from
the brief, your chosen design and the repository. Do not ask the user to fill them.
Use concrete current facts; distinguish planned architecture from code that exists.
Remove unused headings and fake entries rather than inventing decisions, blocked
work, test results or human feedback. Complete these documents even if the installer
already committed their initial templates.

Preserve the working agreements and their conditions when tailoring the resident
instructions. Replace editorial placeholders without shortening away requirements,
including commit checkpoints, checks and authorization boundaries.

In `docs/DECISIONS.md`, record reversible choices as Settled, with reasons and what
would justify revisiting them. Use Open only for real unresolved decisions needing
the user. If that part is absent, record decisions in the resident file. Empty TODO
lists and an explicit "No review rounds yet" are valid initial states. Keep useful
blank formats as labeled examples, separate from live entries.

If `docs/CHECK-GATE.md` is installed, follow it now. It either contains a recipe
for a chosen stack or tells you to select the stack and supply commands. Make that
selection from the brief and existing files, record it, and implement the gate in
the project's build configuration. Keep dependencies inside the project and honor
environment instructions. Record the actual gate command in the resident file.
If part 1 is absent, document the checks appropriate to the project instead.

## Continue the repository's history

Assembly commits its additions by default in an existing Git repository, including
one that had no commits. If history already exists, continue it with normal commits
for scaffold completion and implementation. Do not rewrite or replace an installer
commit to recreate an imagined first-two-commit sequence.

If the project still has no commits, create a short `README.md` explaining the
requested product, chosen first interface and language. Describe intended behavior
honestly. Make the first commit contain only that README and the existing license
files. Make the second contain the completed resident instructions, selected
documents in `docs/`, `TODO.md` if installed, gate configuration and `.gitignore`.
Keep application features separate from these setup commits.

Use explicit paths and check staged contents. Leave unrelated staged work intact;
a path-limited commit can keep it out of a setup commit. Never use a blanket add
or reset the user's index to obtain the desired history. `.scaffold/` stays ignored
and is never included in these commits. Honor any explicit instruction to defer
committing.

Setup changes need checks appropriate to their contents: inspect license
attribution, remove active editorial placeholders, verify tracked references and
check configuration or script syntax. A new application has no meaningful test
suite yet. Do not add dummy passing tests or weaken a gate to make that look green;
record the gap and establish real tests with the first behavior. Subsequent
implementation commits must pass the applicable gate.

## Continue the requested work

Do not hand the task back after setup or wait for confirmation of the chosen
interface. Build the first useful behavior, add meaningful tests, run the gate and
address failures. For a new gate, demonstrate that a real failing check makes it
exit nonzero, then restore the working version and run it again. Preserve user
changes while doing this.

Follow the resident commit checkpoints: implement a change, run its applicable
checks, inspect the diff, commit, then continue. Start with the first useful,
checked behavior and commit it before beginning the next independent change.
Setup commits do not replace incremental implementation commits. Honor an explicit
instruction to defer committing.

Where independent review is required, commit checked changes while review is
pending and address findings in focused follow-up commits. Pending review still
prevents readiness.

Keep the scaffold accurate as implementation develops. Record a genuine need for
human review without treating routine reversible choices as review blockers.
Report what works, what was checked and what still needs human judgment.
