import { netlifyContext } from "./deployment.js";
// A preview stays private even when the access credentials are missing.
export function requiresSiteAccess(env, hostname = "") {
  const context = netlifyContext(env);
  return Boolean(
    env.SITE_ACCESS_SHA256 ||
    env.SITE_ACCESS_REQUIRED === "1" ||
    env.VERCEL_ENV === "preview" ||
    (context && context !== "production") ||
    hostname.endsWith(".netlify.app") ||
    (!env.VERCEL_ENV && hostname.endsWith(".vercel.app")),
  );
}

export function validAccessDigest(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
}

export async function validSiteAuthorization(authorization, expectedDigest) {
  if (!validAccessDigest(expectedDigest) || !authorization || authorization.length > 2048)
    return false;
  const token = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(authorization)?.[1];
  if (!token) return false;
  let credentials;
  try {
    credentials = atob(token);
  } catch {
    return false;
  }
  const separator = credentials.indexOf(":");
  if (separator <= 0 || separator === credentials.length - 1) return false;
  const bytes = Uint8Array.from(credentials, (character) => character.charCodeAt(0));
  const actual = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  let difference = 0;
  for (let i = 0; i < actual.length; i++) {
    difference |= actual[i] ^ parseInt(expectedDigest.slice(i * 2, i * 2 + 2), 16);
  }
  return difference === 0;
}

export function isServiceRequest(request) {
  if (
    request.method === "GET" &&
    ["/api/marketing/daily", "/api/billing/reconcile"].includes(request.nextUrl.pathname)
  ) {
    return /^Bearer \S+$/.test(request.headers.get("authorization") || "");
  }
  if (request.method !== "POST") return false;
  // The exact route verifies its signature or bearer token before any DB mutation.
  return (
    (request.nextUrl.pathname === "/api/stripe/webhook" &&
      request.headers.has("stripe-signature")) ||
    (request.nextUrl.pathname === "/api/billing/reconcile" &&
      /^Bearer \S+$/.test(request.headers.get("authorization") || ""))
  );
}
