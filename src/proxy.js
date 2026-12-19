import { contentSecurityPolicy } from "./lib/content-security.js";
import { NextResponse } from "next/server.js";
import { getAdminPath } from "./lib/admin-path.js";
import {
  requiresSiteAccess,
  validAccessDigest,
  validSiteAuthorization,
  isServiceRequest,
} from "./lib/preview-access.js";

function privateResponse(response) {
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.append("Vary", "Authorization");
  return response;
}

function route(request, forwarded) {
  const admin = getAdminPath();
  const pathname = request.nextUrl.pathname;
  if (pathname === `/${admin}` || pathname.startsWith(`/${admin}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = `/cms-internal${pathname.slice(admin.length + 1)}`;
    return NextResponse.rewrite(url, forwarded);
  }
  if (pathname === "/cms-internal" || pathname.startsWith("/cms-internal/")) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next(forwarded);
}

export async function proxy(request) {
  const restricted = requiresSiteAccess(process.env, request.nextUrl.hostname);
  if (
    process.env.PASSLY_MAINTENANCE === "1" &&
    request.nextUrl.pathname !== "/api/stripe/webhook"
  ) {
    return privateResponse(new Response(null, { status: 503, headers: { "Retry-After": "900" } }));
  }
  if (!restricted) return render(request, false);
  if (isServiceRequest(request)) return privateResponse(NextResponse.next());
  if (!validAccessDigest(process.env.SITE_ACCESS_SHA256)) {
    return privateResponse(new Response("El sitio privado no está disponible.", { status: 503 }));
  }
  if (
    !(await validSiteAuthorization(
      request.headers.get("authorization"),
      process.env.SITE_ACCESS_SHA256,
    ))
  ) {
    return privateResponse(
      new Response("Inicia sesión para ver este sitio privado.", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Passly", charset="UTF-8"' },
      }),
    );
  }
  return render(request, true);
}

function render(request, restricted) {
  const path = request.nextUrl.pathname;
  const headers = new Headers(request.headers);
  if (restricted) headers.delete("authorization");
  headers.delete("x-nonce");
  headers.delete("content-security-policy");
  const page = !path.startsWith("/api/") && !path.startsWith("/_next/");
  let policy;
  if (page) {
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
    policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", policy);
  }
  const response = route(request, { request: { headers } });
  if (policy) response.headers.set("Content-Security-Policy", policy);
  if (restricted) return privateResponse(response);
  if (
    path.startsWith("/api/") ||
    request.cookies.has("politest_session") ||
    request.cookies.has("politest_guest") ||
    path.startsWith("/clase/")
  ) {
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  }
  return response;
}

// Omitting matcher also protects public assets, Next.js bundles and image URLs.
