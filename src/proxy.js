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
  if (!requiresSiteAccess(process.env, request.nextUrl.hostname)) return route(request);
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
  const headers = new Headers(request.headers);
  headers.delete("authorization");
  const forwarded = { request: { headers } };
  return privateResponse(route(request, forwarded));
}

// Omitting matcher also protects public assets, Next.js bundles and image URLs.
