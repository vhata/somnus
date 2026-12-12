// Who is asking. In production Cloudflare Access sits in front of the site
// and signs a token into every request; the Worker checks that token itself,
// so the API is closed even if the Worker is reached some other way.

import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

import { Forbidden, Misconfigured } from "./errors";

/** The single user of an unauthenticated local server. */
export const LOCAL_USER = "local";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const remoteKeys = new Map<string, JWTVerifyGetKey>();

export interface AuthEnv {
  AUTH_MODE: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
}

/**
 * The user id for this request. Throws Forbidden when the caller has no
 * valid Access token, and Misconfigured when the deployment has not been
 * told how to check one. `keys` replaces the team's published keys in tests.
 */
export async function authenticate(
  request: Request,
  env: AuthEnv,
  keys?: JWTVerifyGetKey,
): Promise<string> {
  if (env.AUTH_MODE === "none") {
    // Honoured only on this machine, so a deployment left on "none" is closed.
    if (LOCAL_HOSTS.has(new URL(request.url).hostname)) return LOCAL_USER;
    throw new Misconfigured('AUTH_MODE "none" is only for local development');
  }
  if (env.AUTH_MODE !== "access" || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    throw new Misconfigured("set AUTH_MODE, ACCESS_TEAM_DOMAIN and ACCESS_AUD");
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw new Forbidden("no Access token");

  const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
  let getKey = keys ?? remoteKeys.get(issuer);
  if (!getKey) {
    getKey = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    remoteKeys.set(issuer, getKey);
  }
  let payload;
  try {
    ({ payload } = await jwtVerify(token, getKey, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
    }));
  } catch {
    throw new Forbidden("invalid Access token");
  }
  const user = typeof payload.email === "string" && payload.email ? payload.email : payload.sub;
  if (!user) throw new Forbidden("Access token names no user");
  return user.toLowerCase();
}
