// Read-only public checks. Keep contact details, query strings, private URLs and HTML out of logs.
import assert from "node:assert/strict";
const base = new URL(
  process.argv[2] || process.env.PASSLY_MONITOR_URL || "https://passly-ingles.vercel.app",
);
async function read(path) {
  const url = new URL(path, base);
  assert.equal(url.origin, base.origin);
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  assert.equal(res.status, 200);
  if (res.headers.get("content-type")?.includes("text/html")) {
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.match(res.headers.get("strict-transport-security") || "", /max-age=[1-9]/);
    const policy = res.headers.get("content-security-policy") || "";
    const script = policy.split(";").find((part) => part.trim().startsWith("script-src "));
    assert.match(script || "", /'nonce-[^']+'/);
    assert.doesNotMatch(script, /unsafe-inline|unsafe-eval/);
    assert.match(policy, /frame-ancestors 'none'/);
  }
  return res.text();
}

async function monitor() {
  const icon = await fetch(new URL("/favicon-96.png", base), {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  assert.equal(icon.status, 200);
  assert(icon.headers.get("content-type")?.includes("image/png"));
  const bytes = Buffer.from(await icon.arrayBuffer());
  assert.equal(bytes.readUInt32BE(16), 96);
  assert.equal(bytes.readUInt32BE(20), 96);
  const sitemap = await read("/sitemap.xml");
  const paths = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, href]) => {
    const url = new URL(href);
    assert.equal(url.origin, base.origin);
    assert(!url.search && !url.hash);
    return url.pathname;
  });
  assert(paths.length > 100);
  assert(
    !paths.some((p) =>
      /^\/(?:api|clase|profesores|intentos|resultados|mi-cuenta|cms-internal)\//.test(p),
    ),
  );
  const targets = new Set([
    "/",
    "/blog",
    "/listening",
    "/gramatica",
    "/simulacros",
    "/privacidad",
    "/formularios/derechos",
  ]);
  const hubs = paths.filter((p) => p.startsWith("/certificados/"));
  const juniors = paths.includes("/juniors");
  if (juniors) targets.add("/juniors");
  assert.equal(hubs.length, juniors ? 7 : 4);
  for (const p of hubs) targets.add(p);
  const day = Math.floor(Date.now() / 86400000);
  for (const prefix of ["/practicar/", "/gramatica/", "/simulacros/", "/blog/"]) {
    const pages = paths.filter((p) => p.startsWith(prefix));
    assert(pages.length > 0);
    for (let n = 0; n < Math.min(5, pages.length); n++)
      targets.add(pages[(day * 5 + n) % pages.length]);
  }
  let index = 0;
  for (const path of targets) {
    index++;
    try {
      const body = await read(path);
      assert(body.includes('href="/favicon-96.png"'));
      if (path != "/formularios/derechos") {
        assert(body.includes('name="description"'));
        const hidden = body.includes('name="robots" content="noindex');
        assert.equal(hidden, path === "/privacidad");
      }
      assert(/<h1[ >]/.test(body) && body.includes("<title>"));
      assert(!body.includes("NEXT_HTTP_ERROR_FALLBACK") && !body.includes('digest":"'));
    } catch {
      throw Error("Page check " + index + " failed in " + (path.split("/")[1] || "home"));
    }
  }
  console.log("Checked", targets.size, "public pages and", paths.length, "sitemap URLs");
}
monitor().catch((error) => {
  console.error(
    error.message?.startsWith("Page check ")
      ? error.message
      : "Public service or sitemap check failed",
  );
  process.exitCode = 1;
});
