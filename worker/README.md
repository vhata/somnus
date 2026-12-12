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

## The deployment

It runs at https://somnus.vhata.workers.dev on the owner's Cloudflare account:
a Worker named `somnus`, a D1 database named `somnus`, and Cloudflare Access
in front of all traffic. Preview URLs are off.

To ship a change:

```sh
npx wrangler d1 migrations apply somnus --remote   # only if migrations/ changed
npm run deploy
```

Deploying is the owner's call each time; see the Docket settings in
`../AGENTS.md`.

How it was set up, for doing it again elsewhere:

1. `npx wrangler d1 create somnus`, and the printed id into `database_id` in
   `wrangler.jsonc`.
2. `npx wrangler d1 migrations apply somnus --remote`
3. `npx wrangler deploy`. With no Access settings yet, the API answers 500 to
   everyone, so this first deploy exposes only the static page.
4. In the dashboard: the Worker, then Domains, then "Enable Access" on the
   `workers.dev` row. Scope "All traffic", and a policy. The one in use is
   "Cloudflare account members", which is the owner alone while the account
   has one member.
5. The dashboard did not show the team domain or audience tag. Both are in
   the login redirect: `curl -sI https://<hostname>/` returns a `Location` of
   `https://<team>.cloudflareaccess.com/cdn-cgi/access/login/...?kid=<AUD>`.
   They go in `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`.
6. `npx wrangler deploy` again, then log in and open `/api/profiles`. A JSON
   list means the Worker accepted the Access token.

Planning a session parses many Archive responses, and the CPU time that takes
on Cloudflare has not been measured. If plans fail with a CPU limit error, the
account's plan is the first thing to check.

`AUTH_MODE` stays `access`. With the Access settings missing or wrong, the API
answers 500 or 403 and serves nothing; `AUTH_MODE=none` is ignored on any
hostname other than localhost.
