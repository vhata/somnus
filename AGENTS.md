## Start here

Read `docs/STARTUP.md` before asking setup questions or treating placeholders as
requirements. Complete the scaffold from the user's product brief and the
repository, then continue the requested work. This is the repository's local
workflow; coordinating work or review does not require another workflow package.

## This project: `<name>`

<One paragraph: what this is, who uses it, what it talks to. Enough that someone who
has never opened the repo knows what they are looking at.>

Read these first:

- `docs/CHECK-GATE.md` — choose and apply the gate commands during startup.
- `TODO.md` — open work, and what blocks each item. Before you stop to ask a
  question, check whether it belongs here instead: write the entry with its
  `Blocked by:` line and carry on with something in **Ready**.
- `docs/ARCHITECTURE.md` — the layout and every contract between the parts. Read it
  before changing a seam, and update it in the same commit that changes one.
- `docs/DECISIONS.md` — what was decided and what was deliberately left out. Check the
  **Deferred** list before building something that was not asked for, and the
  **Open** list before asking a question that may already be settled.
- `docs/FEEDBACK-LOG.md` — what human reviewers reported, in rows. Add results here
  rather than leaving them in conversation, and read the last entry before changing
  anything it covers.

### Working agreements

- **Make reversible choices and proceed.** Use the brief, existing conventions and
  the simplest useful design. If the user says they do not know which interface or
  approach they want, that choice is delegated: choose, state the reason, record
  it, and build. Do not turn it into a preference questionnaire or confirmation.
- **Ask only for a fact or authority you need to proceed correctly.** First inspect
  the repository and available evidence. An unknown preference with a reasonable,
  reversible default is not a blocker. Record a real blocker in `TODO.md` if it is
  installed, otherwise here, and continue independent work.
- **Local implementation, checks and commits are authorized by the task.** Follow
  existing repository rules. Continue any setup commit made by the installer;
  `docs/STARTUP.md` also covers projects with no commits. Publishing, deploying,
  merging into an existing main
  branch, spending money and destructive operations need explicit authorization
  unless already granted. User instructions override these defaults.
- **The gate is `<command>`.** It must pass before <push / commit / handing back>.
  <Fill this from the installed recipe or existing checks during startup. The
  startup guide explains validation for setup changes before application tests exist.>
- **Evidence before claims.** Run the check and read its output before saying
  something works. Say plainly what was not verified, especially <the part of this
  project a machine cannot judge — how it looks, how it sounds, whether the wording
  is right. If everything here is machine-checkable, say that instead.>
- **Tests with behaviour changes; test-first for bug fixes.** <Or your own rule. If
  you do not want tests, say so explicitly — an agent that has not been told will
  write them, or feel bad about not writing them, and either way it will ask.>
- **Commit before moving on.** For work spanning several independently checkable
  changes, briefly identify intended commit boundaries before implementation.
  Include related tests and documentation in each change; keep unrelated changes
  in separate commits. Once a change passes its applicable checks, inspect the
  diff and commit it before starting the next independent change. Continue working
  after committing; do not accumulate completed changes until the entire task is
  finished. Keep necessary dependencies together so intermediate commits work;
  a small task may need only one commit. Honor explicit instructions to defer
  committing.
- **Commits:** use the project's configured author identity and existing message
  conventions. Do not invent an author or add agent attribution.
- <Anything you have already had to say twice. That is the real test of whether a
  line belongs here.>

### Keeping this current

When you learn something that cost you more than a few minutes to work out — a
workaround, a platform quirk, an assumption that turned out wrong — write it into
this file before you finish, under the heading it belongs to. The next session
starts where you stopped, not where you started.

### What we know about <the awkward part of this project>

<Delete this heading if there is nothing yet. Otherwise it is where the accrued
knowledge lands: the upstream API that 403s for three seconds after a key is minted,
the test that is flaky on CI only, the build step that needs a flag nobody
remembers. One bullet each, with the fix.>
