import { env } from "cloudflare:workers";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, expect, it } from "vitest";

import { createHandler, type Deps } from "../src/index";
import { seeded } from "../src/rng";
import { Store } from "../src/store";
import { FakeArchive } from "./fake";

const BOOK = "ia:adventures_holmes";
const JSON_TYPE = { "Content-Type": "application/json" };
const LOCAL = { ...env, AUTH_MODE: "none" };

function handler(deps: Deps = {}) {
  const worker = createHandler({ fetchJson: new FakeArchive().fetchJson, rng: seeded(1), ...deps });
  return (request: Request, environment: Env = LOCAL) =>
    worker.fetch!(request as Parameters<NonNullable<typeof worker.fetch>>[0], environment, {
      waitUntil() {},
      passThroughOnException() {},
    } as unknown as ExecutionContext);
}

function post(path: string, body: unknown, headers: Record<string, string> = JSON_TYPE) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

it("serves profiles in display order", async () => {
  const response = await handler()(new Request("http://localhost/api/profiles"));
  expect(response.status).toBe(200);
  const body = (await response.json()) as { buzz: string }[];
  expect(body.map((p) => p.buzz)).toEqual(["wired", "buzzy", "nearly"]);
});

it("plans a session and remembers the book it chose", async () => {
  const response = await handler()(post("/api/session", { buzz: "nearly" }));
  expect(response.status).toBe(200);
  const plan = (await response.json()) as { stages: { name: string; queue: { id: string }[] }[] };
  expect(plan.stages.map((s) => s.name)).toEqual(["settle", "drift"]);
  expect(plan.stages[0]!.queue[0]!.id).toBe(`${BOOK}#0`);

  const state = await new Store(env.DB).load("local");
  expect(state.serial).toEqual({ group: BOOK, index: 0, position_s: 0 });
});

it("events change what the next session offers", async () => {
  const fetch = handler();
  await fetch(post("/api/session", { buzz: "nearly" }));
  const progress = { type: "progress", id: `${BOOK}#0`, group: BOOK, serial_index: 0, position_s: 600 };
  expect((await fetch(post("/api/event", progress))).status).toBe(200);

  let plan = (await (await fetch(post("/api/session", { buzz: "nearly" }))).json()) as {
    stages: { queue: { id: string; group: string; start_s: number }[] }[];
  };
  expect(plan.stages[0]!.queue[0]).toMatchObject({ id: `${BOOK}#0`, start_s: 480 });

  const skipped = { type: "skipped", id: `${BOOK}#0`, group: BOOK, serial_index: 0, position_s: 610 };
  expect((await fetch(post("/api/event", skipped))).status).toBe(200);
  plan = await (await fetch(post("/api/session", { buzz: "nearly" }))).json();
  expect(plan.stages[0]!.queue.every((i) => i.group !== BOOK)).toBe(true);
});

it("refuses what it should", async () => {
  const fetch = handler();
  const status = async (request: Request) => (await fetch(request)).status;
  expect(await status(post("/api/session", { buzz: "nope" }))).toBe(400);
  expect(await status(post("/api/session", ["buzzy"]))).toBe(400);
  expect(await status(post("/api/session", "{not json"))).toBe(400);
  expect(await status(post("/api/session", ""))).toBe(400);
  expect(await status(post("/api/session", { buzz: "x".repeat(70_000) }))).toBe(400);
  expect(await status(post("/api/session", { buzz: "buzzy" }, {}))).toBe(415); // A form post.
  expect(await status(post("/api/nothing", { a: 1 }))).toBe(404);
  expect(await status(new Request("http://localhost/api/session"))).toBe(404);
  const bad = { type: "progress", id: "x#1", group: "x", serial_index: 1, position_s: "soon" };
  expect(await status(post("/api/event", bad))).toBe(400);
});

it("hands everything outside the API to the static files", async () => {
  const seen: string[] = [];
  const assets = {
    fetch: async (request: Request) => {
      seen.push(new URL(request.url).pathname);
      return new Response("page");
    },
  } as unknown as Fetcher;
  const fetch = handler();
  const response = await fetch(new Request("http://localhost/"), { ...LOCAL, ASSETS: assets });
  expect(await response.text()).toBe("page");
  await fetch(new Request("http://localhost/style.css"), { ...LOCAL, ASSETS: assets });
  expect(seen).toEqual(["/", "/style.css"]);
});

it("serves the built noise loop with byte ranges", async () => {
  const request = new Request("http://localhost/noise.wav", { headers: { Range: "bytes=0-3" } });
  const response = await handler()(request);
  expect(response.status).toBe(206);
  expect(response.headers.get("Content-Range")).toMatch(/^bytes 0-3\/\d{7}$/);
  expect(new TextDecoder().decode(await response.arrayBuffer())).toBe("RIFF");
});

// Cloudflare Access.

const TEAM = "example.cloudflareaccess.com";
const AUD = "aud-tag-of-the-somnus-application";
const ACCESS = { ...env, AUTH_MODE: "access", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };

let keys: Deps["accessKeys"];
let sign: (claims: Record<string, unknown>, options?: { aud?: string; iss?: string; exp?: string }) => Promise<string>;
let forged: string;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" }] });
  sign = (claims, options = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(options.iss ?? `https://${TEAM}`)
      .setAudience(options.aud ?? AUD)
      .setIssuedAt()
      .setExpirationTime(options.exp ?? "5m")
      .sign(pair.privateKey);
  const stranger = await generateKeyPair("RS256");
  forged = await new SignJWT({ email: "ann@example.com" })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(`https://${TEAM}`)
    .setAudience(AUD)
    .setExpirationTime("5m")
    .sign(stranger.privateKey);
});

function withToken(token: string | null, path = "/api/profiles") {
  const headers: Record<string, string> = token ? { "Cf-Access-Jwt-Assertion": token } : {};
  return new Request(`https://somnus.example.com${path}`, { headers });
}

it("lets a valid Access token in, and keys state by its email", async () => {
  const fetch = handler({ accessKeys: keys });
  const token = await sign({ email: "Ann@Example.com" });
  expect((await fetch(withToken(token), ACCESS)).status).toBe(200);

  const request = new Request("https://somnus.example.com/api/session", {
    method: "POST",
    headers: { ...JSON_TYPE, "Cf-Access-Jwt-Assertion": token },
    body: JSON.stringify({ buzz: "nearly" }),
  });
  expect((await fetch(request, ACCESS)).status).toBe(200);
  const store = new Store(env.DB);
  expect((await store.load("ann@example.com")).serial?.group).toBe(BOOK);
  expect((await store.load("local")).serial).toBeNull();
});

it("turns away anything else", async () => {
  const fetch = handler({ accessKeys: keys });
  const status = async (token: string | null) => (await fetch(withToken(token), ACCESS)).status;
  expect(await status(null)).toBe(403);
  expect(await status("not-a-token")).toBe(403);
  expect(await status(forged)).toBe(403);
  expect(await status(await sign({ email: "ann@example.com" }, { aud: "another-app" }))).toBe(403);
  expect(await status(await sign({ email: "ann@example.com" }, { iss: "https://evil.example" }))).toBe(403);
  expect(await status(await sign({ email: "ann@example.com" }, { exp: "-1m" }))).toBe(403);
  expect(await status(await sign({}))).toBe(403); // Valid, but names nobody.
});

it("is closed when the deployment is not configured", async () => {
  const fetch = handler({ accessKeys: keys });
  const token = await sign({ email: "ann@example.com" });
  const status = async (environment: Env) => (await fetch(withToken(token), environment)).status;
  expect(await status({ ...ACCESS, ACCESS_AUD: "" })).toBe(500);
  expect(await status({ ...ACCESS, ACCESS_TEAM_DOMAIN: "" })).toBe(500);
  expect(await status({ ...ACCESS, AUTH_MODE: "" })).toBe(500);
  // "none" is honoured on this machine only, never on a public hostname.
  expect(await status({ ...ACCESS, AUTH_MODE: "none" })).toBe(500);
});
