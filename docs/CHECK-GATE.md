# Choose and implement the check gate

The stack has not been selected yet. Choose it from the user's product brief and
the existing repository, then supply the appropriate commands as part of startup.
A reasonable reversible stack choice is delegated work, not a preference question
to hand back to the user.

1. Inspect existing build files, dependencies and tests. Reuse a stack already in
   place unless the task requires a change. For an empty project, select a stack
   suited to the requested product and record the choice in `docs/DECISIONS.md` if
   installed, otherwise in the resident instructions.
2. Add one command that runs the project's formatting checks, lint, type checks
   where applicable and meaningful tests. Name it `check` using the chosen build
   tool or a small local script, and make every failed check produce a nonzero exit.
3. Order cheap checks before expensive ones. Keep dependencies in the project's
   environment and follow the user's environment instructions. Do not install
   unrelated tooling merely to reproduce a template.
4. Replace these deferred instructions with the actual command and its scope, and
   record the command in the resident file. Explain any important behavior that
   automated checks cannot judge; `docs/OBSERVABILITY.md` covers that distinction.
5. Add real tests with the first useful behavior. Demonstrate a real failure that
   makes the gate fail, restore the working version and rerun it successfully.

An empty project does not yet have an application test suite. Validate setup files
with the checks relevant to them, record what is still absent, and establish the
full gate with the first behavior. Do not create dummy passing tests or ignore
failures to make an incomplete gate look finished.

These instructions are tracked so a clone can complete setup without local
`.scaffold/` metadata or access to the kit that produced them.
