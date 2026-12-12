// The Worker: plans sessions and records what happened. The page is static
// files that never reach this code; the noise loop passes through it only so
// that byte ranges are honoured.

import type { JWTVerifyGetKey } from "jose";

import { authenticate } from "./access";
import { Archive, type FetchJson } from "./archive";
import { BadRequest, Forbidden, Misconfigured } from "./errors";
import { applyEvent, parseEvent } from "./events";
import { buildPlan, profiles } from "./planner";
import { ranged } from "./range";
import type { Rng } from "./rng";
import { defaultCatalog } from "./sources";
import { Store } from "./store";

const MAX_BODY = 64 * 1024;
const NOISE_PATH = "/noise.wav";

/** Replaceable parts, so tests need neither the network nor luck. */
export interface Deps {
  fetchJson?: FetchJson;
  rng?: Rng;
  now?: () => number;
  accessKeys?: JWTVerifyGetKey;
}

function json(payload: unknown, status = 200): Response {
  return Response.json(payload, { status, headers: { "Cache-Control": "no-store" } });
}

async function readObject(request: Request): Promise<Record<string, unknown>> {
  // Refuse on the declared length first, so an oversized body is never read.
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) {
    throw new BadRequest("missing or oversized body");
  }
  const raw = await request.text();
  if (raw.length === 0 || raw.length > MAX_BODY) throw new BadRequest("missing or oversized body");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new BadRequest("body is not JSON");
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new BadRequest("body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

export function createHandler(deps: Deps = {}): ExportedHandler<Env> {
  const catalog = defaultCatalog(new Archive(deps.fetchJson));
  const rng = deps.rng ?? Math.random;

  async function api(request: Request, env: Env, path: string): Promise<Response> {
    const user = await authenticate(request, env, deps.accessKeys);
    const store = new Store(env.DB);

    if (request.method === "GET" && path === "/api/profiles") return json(profiles());
    if (request.method !== "POST") return json({ error: "not found" }, 404);
    // Requiring JSON keeps other sites' forms from posting here.
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
      return json({ error: "send JSON" }, 415);
    }

    if (path === "/api/session") {
      const body = await readObject(request);
      const state = await store.load(user, deps.now);
      const plan = await buildPlan(String(body.buzz), catalog, state, rng);
      await store.apply(user, state.ops);
      return json(plan);
    }
    if (path === "/api/event") {
      const event = parseEvent(await readObject(request));
      const state = await store.load(user, deps.now);
      applyEvent(state, event);
      await store.apply(user, state.ops);
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  }

  return {
    async fetch(request, env) {
      const path = new URL(request.url).pathname;
      if (path === NOISE_PATH) {
        // Fetched without the Range header, so the slice is always ours to cut.
        return ranged(request, await env.ASSETS.fetch(new Request(request.url)));
      }
      if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
      try {
        return await api(request, env, path);
      } catch (err) {
        if (err instanceof BadRequest) return json({ error: err.message }, 400);
        if (err instanceof Forbidden) return json({ error: err.message }, 403);
        if (err instanceof Misconfigured) {
          console.error(err.message);
          return json({ error: "this deployment is not configured" }, 500);
        }
        throw err;
      }
    },
  };
}

export default createHandler();
