# The hosted Worker

Somnus as a Cloudflare Worker: the same page and the same API as the local
Python server, with history in a D1 database and Cloudflare Access in front.
The design and its contracts are in `../docs/ARCHITECTURE.md`; the reasons are
in `../docs/DECISIONS.md`.

## Working on it

Needs Node 22 or later.

```sh
npm install
cp .dev.vars.example .dev.vars                      # AUTH_MODE=none, local only
npx wrangler d1 migrations apply somnus --local     # creates the local database
npm run dev                                         # http://localhost:8787
npm run check                                       # build, types, tests
```

`npm run check` builds `public/` (the page copied from `../somnus/static`, plus a
generated `noise.wav`), generates the binding types, type-checks, and runs the
tests inside the Workers runtime with a real local D1. The tests use the
recorded Archive responses in `../tests/fixtures` and never touch the network.

With `AUTH_MODE=none` the dev server trusts any request whose `Host` is
localhost, so do not bind it to a network address.

`npm run dev` talks to the real Internet Archive. Do not open it in a browser
with the sound on at night; see `../AGENTS.md` for the muted headless recipe.

## Deploying

This has not been deployed. The steps below create resources on a Cloudflare
account (a Worker and a D1 database), so check Cloudflare's current pricing
and limits first. The dashboard steps are written from the documentation and
have not been exercised.

1. `npx wrangler login`
2. `npx wrangler d1 create somnus`, then put the printed id in `database_id`
   in `wrangler.jsonc`.
3. `npx wrangler d1 migrations apply somnus --remote`
4. In Cloudflare Zero Trust, add a self-hosted Access application for the
   hostname the Worker will be served on, with a policy that allows only you.
   For a `workers.dev` hostname, Access is switched on from the Worker's
   Domains and Routes settings.
5. Copy the team domain (`<team>.cloudflareaccess.com`) and the application's
   AUD tag into `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`.
6. `npm run deploy`
7. Check that it is closed: `curl -i https://<hostname>/api/profiles` without
   logging in must not return 200.

Planning a session parses many Archive responses, and the CPU time that takes
on Cloudflare has not been measured. If plans fail with a CPU limit error, the
account's plan is the first thing to check.

`AUTH_MODE` stays `access`. With the Access settings missing or wrong, the API
answers 500 or 403 and serves nothing; `AUTH_MODE=none` is ignored on any
hostname other than localhost.
