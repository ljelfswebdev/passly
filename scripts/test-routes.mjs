import "next/dist/server/node-environment.js";
process.env.POLITEST_DISABLE_EXTERNAL = "1";
import { MockedResponse } from "next/dist/server/lib/mock-request.js";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { tilesFor } from "../src/lib/learning/exercises.js";
import { validateChallenges } from "../src/lib/admin/challenges.js";
import { testData } from "../tests/fixtures.js";
import { testStore } from "../tests/adapter.js";
import next from "next";
import fs from "node:fs";
import sharp from "sharp";
import Stripe from "stripe";
import assert from "node:assert/strict";
import { formRevision } from "../src/lib/forms.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
process.env.NODE_ENV = "production";
process.env.CRON_SECRET = randomBytes(32).toString("hex");
process.env.RATE_LIMIT_STORE = "memory";
process.env.AUTH_SECRET = randomBytes(40).toString("hex");
process.env.MONGODB_URI = "";
process.env.ADMIN_PATH = "admin";
process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_" + randomBytes(32).toString("hex");
for (const key of Object.keys(process.env)) {
  if (/^STRIPE_PRICE_(JUNIORS|PLUS|TEACHER)_/.test(key)) process.env[key] = "";
}
process.env.STRIPE_PRICE_ID = "price_fixture";
process.env.STRIPE_PRODUCT_ID = "product_fixture";
process.env.SMTP_URL = "";
process.env.FORM_NOTIFICATION_EMAIL = "forms@example.test";
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
function gameAnswer(q) {
  let value = q.answer || "Test response";
  if (q.play?.kind === "word") value = q.accepted[0];
  if (q.type === "writing" && q.minimum) {
    value = Array(q.minimum).fill("word").join(" ");
  }
  if (q.type === "arrange") {
    const tiles = [...q.tiles];
    value = tilesFor(q.accepted[0])
      .map((word) => {
        const n = tiles.indexOf(word);
        tiles[n] = null;
        return n;
      })
      .join(",");
  }
  return value;
}

const snapshot = testData();
if (process.env.POLITEST_TEST_CHALLENGES && process.env.POLITEST_TEST_SNAPSHOT) {
  snapshot.challenges = validateChallenges(
    JSON.parse(fs.readFileSync(process.env.POLITEST_TEST_CHALLENGES, "utf8")),
  );
}
if (process.env.POLITEST_TEST_ADVENTURES && process.env.POLITEST_TEST_SNAPSHOT) {
  const { validateAdventures } = await import("../src/lib/admin/adventures.js");
  snapshot.adventures = validateAdventures(
    JSON.parse(fs.readFileSync(process.env.POLITEST_TEST_ADVENTURES, "utf8")),
  );
}
globalThis.__politestTestAdapter = testStore({ posts: true });
const { items: menus, locations } = snapshot.fields.menus;
const headerMenu = menus.find((menu) => menu.id === locations.header);
const canNest =
  locations.header !== locations.footer &&
  !menus.some((menu) => menu.links.some((row) => row.submenu === locations.header));
const submenuControls = canNest ? headerMenu.links.length : 0;
const app = next({ dev: false, dir: process.cwd(), hostname: "localhost", port: 3000 });
await app.prepare();
const handle = app.getRequestHandler();
const jar = new Map();
const nonces = new Set();
const visual = process.argv.includes("--visual"),
  pages = {};
let state = "Público";
async function visit(url, data, method = data ? "POST" : "GET", range = "", headers = {}) {
  const chunks = [];
  const req = new IncomingMessage(new Socket());
  req.url = url;
  req.method = method;
  req.headers = {
    ...headers,
    ...(range ? { range } : {}),
    host: "localhost:3000",
    origin: "http://localhost:3000",
    "content-type": "application/json",
    cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
  };
  if (data) req.push(Buffer.from(JSON.stringify(data)));
  req.push(null);
  req.complete = true;
  const res = new MockedResponse({
    socket: req.socket,
    resWriter: (c) => {
      chunks.push(Buffer.from(c));
      return true;
    },
  });
  Object.defineProperty(res, "req", { value: req });
  await handle(req, res);
  await res.hasStreamed;
  for (const header of [res.getHeader("set-cookie") || []]
    .flat()
    .flatMap((h) => h.split(/,\s*(?=politest_)/))) {
    const [k, v] = header.split(";")[0].split("=");
    if (v) jar.set(k, v);
    else jar.delete(k);
  }
  if (res.getHeader("content-type") === "video/mp4") {
    assert.equal(res.getHeader("cache-control"), "private, no-store");
    assert.equal(res.getHeader("accept-ranges"), "bytes");
    return { status: res.statusCode, body: Buffer.concat(chunks) };
  }
  if (res.getHeader("content-type") === "image/jpeg") {
    assert.equal(res.getHeader("cache-control"), "private, no-store");
    const bytes = Buffer.concat(chunks);
    const { width, height, format } = await sharp(bytes).metadata();
    assert.deepEqual([width, height, format], [1080, 1350, "jpeg"]);
    return { status: res.statusCode, body: bytes };
  }
  const body = Buffer.concat(chunks).toString();
  console.log(method, url, res.statusCode, body.length);
  // With a streamed loading screen Next can send the redirect after the HTTP headers.
  const streamed = body.match(
    /<meta [^>]*id="__next-page-redirect"[^>]*content="[01];url=([^"]+)"/,
  );
  if (streamed) {
    assert.equal(url, "/admin/login");
    assert.equal(res.statusCode, 200);
    return { status: res.statusCode, body, location: streamed[1] };
  }
  // A streamed notFound boundary can have status 200 and no page heading.
  if (body.includes("NEXT_HTTP_ERROR_FALLBACK;404") && url === "/blog/qa-temp")
    return { status: res.statusCode, body };
  if (!url.startsWith("/api/") && res.statusCode === 200 && body.includes("<html")) {
    const policy = res.getHeader("content-security-policy") || "";
    const nonce = policy.match(/script-src 'self' 'nonce-([^']+)'/)?.[1];
    assert.ok(nonce && !nonces.has(nonce), "Missing or reused CSP nonce on " + url);
    nonces.add(nonce);
    for (const [tag] of body.matchAll(/<script\b[^>]*>/gi)) {
      if (tag.includes("application/ld+json") || tag.includes(" src=")) continue;
      assert.ok(tag.includes('nonce="' + nonce + '"'), "Missing inline script nonce on " + url);
    }
    assert.equal(body.match(/<h1[ >]/g)?.length, 1, url);
    assert.equal(
      body.match(/<section[ >]/g)?.length || 0,
      body.match(/<section[^>]*><div class="container"><div/g)?.length || 0,
      url,
    );
    assert.doesNotMatch(body, /<(?:select|option|optgroup|datalist)\b/i, url);
    const expectedControls = {
      "/diagnostico": [null],
      "/mi-cuenta": snapshot.fields.studio ? ["route", "studyMinutes", "topic"] : [],
      "/gramatica": ["ruta", "nivel", "acceso", "estado"],
      "/simulacros": [
        "ruta",
        ...(snapshot.fields.listings.mocks.skillLabel ? ["destreza"] : []),
        "tiempo",
        "acceso",
        "estado",
      ],
      "/mi-cuenta/ejercicios": ["ruta", "estado"],
      "/mi-cuenta/simulacros": ["ruta", "estado"],
      "/mi-cuenta/perfil": [
        "route",
        "preference",
        "zone",
        ...(snapshot.fields.studio ? ["studyMinutes", "studySkill"] : []),
      ],
      "/blog": ["tema", "examen", "orden"],
      "/admin": [null],
      "/admin/marketing": [null],
      "/admin/ingresos": [null, "period", "filter"],
      "/admin/login": [null],
      "/admin/paginas/portada": [null, null, null],
      "/admin/paginas": [null],
      "/admin/menus": Array(5 + submenuControls).fill(null),
      "/admin/envios": [null, "form", "status"],
      "/admin/blog": [null, "estado"],
      "/admin/blog/new": [null, null, null, null],
      "/admin/temario": [null, "estado", "ruta", "plan"],
      "/admin/simulacros": [null, "estado", "ruta", "plan"],
      "/admin/certificados": [null, "estado"],
      "/admin/importar": [null, null],
    }[url.split("?")[0]];
    if (expectedControls) {
      const fields = body.match(/<input[^>]*role="combobox"[^>]*>/g) || [];
      assert.equal(fields.length, expectedControls.length, url + " · combobox");
      assert.equal(
        (body.match(/politest-select__control\b/g) || []).length,
        expectedControls.length,
        url + " · React Select",
      );
      for (const control of fields) {
        const id = control.match(/ id="([^"]+)"/)?.[1];
        assert.ok(id && body.includes('for="' + id + '"'), url + " · etiqueta");
      }
      for (const field of expectedControls.filter(Boolean)) {
        const hidden = body
          .match(/<input[^>]*type="hidden"[^>]*>/g)
          ?.find((tag) => tag.includes('name="' + field + '"'));
        assert.ok(hidden, url + " · " + field);
        const value = new URL(url, "http://localhost").searchParams.get(field);
        if (value !== null) assert.ok(hidden.includes('value="' + value + '"'), "Valor " + field);
      }
    }
    if (visual && !url.includes("qa-temp")) pages[state + " · " + url] = body;
    if (process.env.POLITEST_QA_DIR)
      fs.writeFileSync(
        process.env.POLITEST_QA_DIR + "/" + (url.replaceAll("/", "-") || "index") + ".html",
        body,
      );
  }
  return { status: res.statusCode, body, location: res.getHeader("location") };
}
async function checkCataloguePage(path) {
  const response = await visit(path);
  assert.equal(response.status, 200, path);
  assert.equal(response.location, undefined, path);
  assert.match(response.body, /<title>[^<]+<\/title>/, path);
  assert.doesNotMatch(
    response.body,
    /NEXT_HTTP_ERROR_FALLBACK|digest":"[^"]+|MONGODB_URI|AUTH_SECRET/,
    path,
  );
}

async function checkStripeWebhook() {
  // No matching customer exists in the empty user table, so the signed
  // event exercises the compiled handler without a Stripe API request.
  const event = {
    id: "evt_route_test",
    type: "invoice.paid",
    livemode: false,
    data: { object: { customer: "cus_unlinked" } },
  };
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const payload = JSON.stringify(event);
  const sign = (timestamp) =>
    Stripe.webhooks.generateTestHeaderString({ secret, payload, timestamp });
  const post = async (body, signature) => {
    const headers = signature ? { "stripe-signature": signature } : {};
    const result = await visit("/api/stripe/webhook", body, "POST", "", headers);
    return result.status;
  };
  const read = () => globalThis.__politestTestAdapter.get("events", event.id);
  process.env.POLITEST_DISABLE_EXTERNAL = "0";
  try {
    assert.equal(await post(event), 400);
    assert.equal(await post(event, "invalid"), 400);
    assert.equal(await post(event, sign(Math.floor(Date.now() / 1000) - 600)), 400);
    assert.equal(await post({ ...event, type: "invoice.payment_failed" }, sign()), 400);
    assert.equal(await read(), null);
    assert.equal(await post(event, sign()), 200);
    const received = await read();
    assert.equal(received.status, "done");
    assert.equal(await post(event, sign()), 200);
    assert.deepEqual(await read(), received);
  } finally {
    process.env.POLITEST_DISABLE_EXTERNAL = "1";
  }
}

try {
  await checkStripeWebhook();
  // A retired access setting in an existing database must not block registrations,
  // free practice, classroom entry or public forms.
  await globalThis.__politestTestAdapter.save("settings", {
    _id: "trial",
    limited: true,
    invitations: [],
  });
  if (snapshot.fields.listings.listening) {
    const page = await visit("/listening");
    const cards =
      page.body.match(/<article[^>]*class="[^"]*listening-card[^"]*"[^>]*>[\s\S]*?<\/article>/g) ||
      [];
    const catalogue = Object.values(snapshot.items)
      .map((item) => item.live)
      .filter((item) => item?.hasAudio);
    const routes = new Set(catalogue.flatMap((item) => item.routes));
    assert.equal(cards.length, routes.size);
    for (const route of routes) {
      const total = catalogue.filter((item) => item.routes.includes(route)).length;
      const card = cards.find((html) => html.includes('id="' + route + '"'));
      assert.ok(card, route);
      const [preview, extra] = card.split('<details class="listening-more">');
      const count = (html) => html?.match(/class="exam-link(?: |")/g)?.length || 0;
      assert.equal(count(preview), Math.min(4, total));
      assert.equal(count(extra), Math.max(0, total - 4));
      if (routes.size > 1) assert.ok(page.body.includes('href="#' + route + '"'));
    }
  }
  const home = await visit("/");
  assert.equal(home.status, 200);
  assert.doesNotMatch(home.body, /href="\/pruebas/);
  assert.equal((await visit("/pruebas?next=%2Fregistro")).location, "/registro");
  assert.equal((await visit("/pruebas?next=%2F%2Fexample.net")).location, "/");
  assert.match((await visit("/registro")).body, /name="email"/);
  assert.ok(home.body.includes(snapshot.fields.guest.primary));
  const head = home.body.split("</head>")[0];
  assert.match(head, /href="\/favicon-96.png"/);
  assert.match(head, /href="\/favicon.ico"/);
  assert.match(head, /<meta name="description" content="[^"]+"/);
  assert.match(home.body, /<img[^>]*fetchpriority="high"[^>]*class="banner-photo/i);
  assert.match(home.body, /aria-controls="movil"[^>]*aria-expanded="false"/);
  const guestBar = home.body.match(/<header[^>]*>[\s\S]*?<nav aria-label="Principal"/)?.[0];
  assert.ok(guestBar);
  assert.doesNotMatch(guestBar, /href="\/diagnostico"/);
  const menu = home.body.match(/<dialog[^>]*id="movil"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(menu && !menu.match(/<dialog[^>]*\bopen\b/));
  for (const link of [
    "blog",
    "gramatica",
    "practicar",
    "simulacros",
    "precios",
    "requisitos",
    "diagnostico",
    "login",
    "registro",
  ])
    assert.ok(menu.includes('href="/' + link + '"'), link);
  if (headerMenu.links.some((row) => row.link === "/profesores" && row.submenu)) {
    const desktop = home.body.match(/<nav aria-label="Principal"[^>]*>[\s\S]*?<\/nav>/)?.[0];
    for (const area of [desktop, menu]) {
      assert.match(area, /href="\/profesores"/);
      assert.match(area, /href="\/clase"/);
    }
    assert.match(menu, /class="mobile-menu__panel mobile-menu__detail"/);
    assert.ok(menu.includes(snapshot.fields.menus.backLabel));
  }
  const signUp = await visit("/registro");
  assert.match(signUp.body, /name="eligible"/);
  assert.match(signUp.body, /name="terms"/);
  function checkSignup(page) {
    const inputs = page.body.match(/<input[^>]+>/g);
    for (const name of ["password", "confirmPassword"]) {
      const fields = inputs.filter((tag) => tag.includes('name="' + name + '"'));
      assert.equal(fields.length, 1);
      assert.match(fields[0], /type="password"/i);
      assert.match(fields[0], /required/i);
      assert.match(fields[0], /autocomplete="new-password"/i);
      assert.match(fields[0], /minlength="15"/i);
    }
  }
  checkSignup(signUp);
  const teacherSignup = await visit("/registro?next=/profesores");
  checkSignup(teacherSignup);
  assert.ok(teacherSignup.body.includes(snapshot.fields.account.register.teacherEligibility));
  const plusTopic = snapshot.items.g05.live;
  assert.equal(plusTopic.access, "plus");
  async function checkPlusTopic(allowed) {
    const lesson = await visit("/gramatica/" + plusTopic.slug);
    const practice = await visit("/practicar/" + plusTopic.slug);
    assert.equal(lesson.status, 200);
    assert.equal(practice.status, 200);
    assert.equal(lesson.body.includes("En esta lección"), allowed);
    assert.equal(practice.body.includes("Empezar sesión"), allowed);
    assert.equal(practice.body.includes("Ver explicación completa"), allowed);
    for (const page of [lesson, practice]) {
      assert.equal(page.body.includes("forma parte de Plus"), !allowed);
      assert.doesNotMatch(page.body, /g05-q01|g05-practice/);
    }
    if (!allowed) {
      if (snapshot.fields.pricing.comingSoon) {
        assert.ok(practice.body.includes(snapshot.fields.pricing.comingSoon));
        assert.doesNotMatch(practice.body, /Muestra gratuita/);
      }
      assert.equal(
        (
          await visit("/api/attempts", {
            mode: "focus",
            topic: plusTopic.id,
            format: "arrange",
            stage: "easy",
          })
        ).status,
        403,
      );
    }
  }
  if (snapshot.fields.studio) {
    const studio = snapshot.fields.studio;
    const page = await visit("/vocabulario");
    assert.equal(page.status, 200);
    assert.ok(page.body.includes(studio.title));
    assert.ok((await visit("/simulacros?destreza=vocabulary")).body.includes(studio.vocabulary));
    assert.equal((await visit("/api/vocabulary", { id: "missing" })).status, 401);
  }
  const openPricing = await visit("/precios");
  if (snapshot.fields.pricing.comingSoon)
    assert.ok(openPricing.body.includes(snapshot.fields.pricing.comingSoon));
  assert.doesNotMatch(openPricing.body, /billing\/checkout/);
  assert.match(openPricing.body, /5,99 €/);
  if (snapshot.fields.pricing.termLabel) {
    assert.match(openPricing.body, /14,99 €/);
    assert.match(openPricing.body, /49,99 €/);
    if (snapshot.fields.pricing.bestValue) {
      const markup = openPricing.body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      const expected = 1 + Number(!!snapshot.fields.juniors) + Number(!!snapshot.fields.classroom);
      assert.equal(markup.split(snapshot.fields.pricing.bestValue).length - 1, expected);
    }
    if (snapshot.fields.pricing.savingsLabel) {
      for (const value of ["2,98 €", "16,6 %", "5,00 €", "21,89 €", "30,5 %", "4,17 €"]) {
        assert.ok(openPricing.body.includes(value), value);
      }
    }
    if (snapshot.fields.juniors) {
      assert.match(openPricing.body, /9,99 €/);
      assert.match(openPricing.body, /34,99 €/);
    }
    if (snapshot.fields.classroom) assert.match(openPricing.body, /119,99 €/);
  }
  assert.equal(openPricing.body.match(/<table\b/g)?.length, snapshot.fields.juniors ? 2 : 1);
  if (snapshot.fields.classroom) assert.match(openPricing.body, /12,99 €/);
  if (snapshot.fields.juniors) {
    assert.match(openPricing.body, /3,99 €/);
    for (const profile of ["starters", "movers", "flyers"]) {
      const query = "?ruta=cambridge-" + profile;
      const hub = await visit("/juniors" + query);
      assert.equal(hub.status, 200);
      assert.ok(hub.body.includes(snapshot.fields.juniors.paint));
      assert.ok(hub.body.includes(snapshot.fields.juniors.hunt));
      const grammar = await visit("/gramatica" + query);
      assert.ok(
        grammar.body.includes('name="ruta"') &&
          grammar.body.includes('value="cambridge-' + profile + '"'),
      );
      assert.equal((await visit("/certificados/cambridge-" + profile)).status, 200);
    }
  }
  await checkPlusTopic(false);
  if (snapshot.fields.listings.mocks.skillLabel) {
    const filtered = await visit(
      "/simulacros?ruta=cambridge-b1-preliminary&destreza=listening&acceso=free",
    );
    assert.match(filtered.body, /name="destreza"[^>]*value="listening"/);
    assert.doesNotMatch(filtered.body, /href="[^"]*b1-mock-01-reading\?volver=/);
    const cleared = await visit("/simulacros?destreza=");
    assert.match(cleared.body, /name="destreza"[^>]*value=""/);
  }
  if (Object.keys(snapshot.items).length > 500) {
    const levelPage = await visit("/certificados/cambridge-b1-preliminary");
    assert.ok(levelPage.body.includes('id="guia"') && levelPage.body.includes('id="simulacros"'));
    assert.match(levelPage.body, /BreadcrumbList/);
    const secondPage = await visit("/gramatica?pagina=2");
    assert.match(secondPage.body, /rel="canonical" href="[^"]+gramatica\?pagina=2"/);
    const filteredPage = await visit(
      "/simulacros?ruta=cambridge-b1-preliminary&destreza=listening&pagina=2",
    );
    assert.match(filteredPage.body, /name="robots" content="noindex/);
    assert.match(filteredPage.body, /aria-current="page"[^>]*>2</);
    assert.match(filteredPage.body, /name="destreza"[^>]*value="listening"/);
    const noResults = await visit("/gramatica?q=missingphrase776");
    assert.match(noResults.body, /No hay resultados/);
  }
  const combinedFilters = "/gramatica?acceso=free&ruta=cambridge-a2-key&nivel=Bases&estado=pending";
  for (const path of [
    "/blog",
    "/blog?tema=examen&examen=cambridge&q=numeros&orden=antiguos",
    "/blog?pagina=2",
    "/blog/plan-ingles-a2-cuatro-semanas",
    "/gramatica",
    combinedFilters,
    "/gramatica/present-perfect",
    "/gramatica/possessive-forms",
    "/practicar",
    "/practicar/be-in-the-present",
    "/practicar/possessive-forms",
    "/como-practicar",
    ...["translation", "pairs", "sort", "correction", "dialogue", "single", "gap"].map(
      (t) => "/como-practicar?tipo=" + t,
    ),
    "/diagnostico",
    "/simulacros",
    "/simulacros?tiempo=short&ruta=cambridge-b1-preliminary&acceso=plus",
    "/simulacros/cambridge-lectura-01",
    "/precios",
    "/requisitos",
    "/certificados/cambridge-a2-key",
    "/certificados/cambridge-b1-preliminary",
    ...snapshot.revisions
      .filter((r) => r.pack.kind === "route" && ["B2", "C1"].includes(r.pack.level))
      .map((r) => "/certificados/" + r.key),
    "/login",
    "/registro",
    "/recuperar",
    "/ayuda",
    "/contacto",
    "/cookies",
    "/aviso-legal",
    "/privacidad",
    "/condiciones",
    "/preguntas-frecuentes",
  ]) {
    const response = await visit(path);
    assert.equal(response.status, 200);
    if (path.startsWith("/blog?tema")) {
      assert.match(response.body, /listening-cambridge-numeros-horas/);
      assert.doesNotMatch(response.body, /plan-ingles-a2-cuatro-semanas/);
    }
    if (path === combinedFilters) {
      assert.match(response.body.replaceAll("<!-- -->", ""), />\d+ temas?<\/p>/);
      assert.match(response.body, /be-in-the-present\?volver=/);
    }
    assert.doesNotMatch(
      response.body,
      /g25-q01|She ___ finished her shift|I always carry ___ camera|My training centre ___ a|MONGODB_URI|AUTH_SECRET/,
    );
  }
  async function api(path, input, method) {
    const { status, body } = await visit("/api/" + path, input, method);
    assert.equal(status, 200, body.slice(0, 160));
    return JSON.parse(body);
  }
  assert.equal(
    (await visit("/api/attempts", { mode: "lesson", topic: "g04", stage: "easy" })).status,
    403,
  );
  if (process.env.POLITEST_TEST_ALL_ROUTES === "1") {
    const sitemap = await visit("/sitemap.xml");
    const paths = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      ([, url]) => new URL(url).pathname,
    );
    assert.ok(paths.length);
    assert.equal(new Set(paths).size, paths.length);
    for (const path of paths) await checkCataloguePage(path);
    console.log("Checked public sitemap pages", paths.length);
  }
  const form = snapshot.fields.forms.items.find((f) => f.id === snapshot.fields.forms.contact);
  const inquiry = {
    id: randomUUID(),
    form: form.id,
    revision: formRevision(form),
    values: Object.fromEntries(
      form.fields.map((f) => [
        f.id,
        f.type === "email" ? "learner@example.test" : f.type === "consent" ? true : "QA input",
      ]),
    ),
  };
  const contact = await visit("/contacto");
  assert.doesNotMatch(contact.body, /forms@example.test|formRecipients|CONTACT_RECIPIENT/);
  assert.match(contact.body, /type="email"/);
  assert.match(contact.body, /type="checkbox"/);
  assert.equal((await visit("/api/forms", { ...inquiry, values: {} })).status, 422);
  assert.deepEqual(await api("forms", inquiry), { ok: true });
  assert.deepEqual(await api("forms", inquiry), { ok: true });
  assert.equal((await globalThis.__politestTestAdapter.list("submissions")).length, 1);
  const attempt = await api("attempts", { mode: "diagnostic", route: "cambridge-a2-key" });
  const path = "attempts/" + attempt.id;
  const play = await visit("/intentos/" + attempt.id);
  assert.match(play.body, /site-header fixed inset-x-0 top-0/);
  assert.equal(play.body.match(/<main\b/g)?.length, 1);
  assert.doesNotMatch(play.body, /The centre is singular|Use have before you|La opción que encaja/);
  const updated = await api(
    path,
    { v: attempt.v, index: 0, value: attempt.questions[0].options[0].id },
    "PATCH",
  );
  const out = await api(path + "/submit", { v: updated.v });
  const result = await visit("/resultados/" + out.id);
  assert.ok(result.body.includes(snapshot.diagnostic[0].feedback.en));
  const original = randomBytes(16).toString("hex");
  const password = randomBytes(16).toString("hex");
  const email = "practice@example.test";
  const change = { currentPassword: original, password, confirmPassword: password };
  assert.equal((await visit("/api/auth/password", change)).status, 401);
  await api("auth/register", {
    eligible: "yes",
    terms: "yes",
    email,
    name: "Lucía",
    claim: "yes",
    password: original,
    confirmPassword: original,
  });
  const disclosure = await visit("/.well-known/security.txt");
  assert.equal(disclosure.status, 200);
  assert.match(disclosure.body, /^Contact: https?:.*\/contacto\nExpires: /);
  const listSessions = await api("auth/sessions", {});
  assert.equal(listSessions.devices.length, 1);
  assert.equal(listSessions.devices[0].current, true);
  assert.deepEqual(Object.keys(listSessions.devices[0]).sort(), [
    "created",
    "current",
    "expires",
    "id",
  ]);
  assert.equal((await visit("/api/billing/reconcile")).status, 403);
  assert.equal((await visit("/api/billing/reconcile", {})).status, 403);
  const firstSession = jar.get("politest_session");
  await api("auth/login", { email, password: original });
  const previousSession = jar.get("politest_session");
  assert.ok(firstSession && previousSession && firstSession !== previousSession);
  assert.equal(
    (await visit("/api/auth/password", { ...change, currentPassword: "incorrect" })).status,
    403,
  );
  assert.equal(
    (await visit("/api/auth/password", { ...change, confirmPassword: "mismatch" })).status,
    400,
  );
  const account = globalThis.__politestTestAdapter;
  const [before] = await account.list("users", { email });
  await account.save(
    "users",
    { ...before, reset: { key: "previous", expires: Date.now() + 50000 } },
    before.v,
  );
  const changed = await api("auth/password", change);
  assert.match(changed.message, /Contraseña actualizada/);
  const after = await account.get("users", before._id);
  assert.ok(!after.reset && after.version === before.version + 1);
  const replacement = jar.get("politest_session");
  assert.ok(replacement && replacement !== previousSession);
  for (const revoked of [firstSession, previousSession]) {
    jar.set("politest_session", revoked);
    assert.equal((await visit("/api/progress")).status, 401);
  }
  jar.set("politest_session", replacement);
  assert.equal((await visit("/api/auth/login", { email, password: original })).status, 401);
  state = "Gratis";
  assert.equal((await api("progress"))[0].id, attempt.id);
  for (const key of [
    "",
    "/progreso",
    "/ejercicios",
    "/simulacros",
    "/simulacros?tiempo=short&ruta=cambridge-b1-preliminary&acceso=plus",
    "/errores",
    "/guardados",
    "/suscripcion",
    "/perfil",
  ]) {
    const accountPage = await visit("/mi-cuenta" + key);
    assert.equal(accountPage.status, 200);
    if (key === "/suscripcion" && snapshot.fields.juniors && snapshot.fields.pricing.termLabel) {
      const periods = accountPage.body.match(/<input\b[^>]*name="term"[^>]*>/g) || [];
      const selected = periods.filter((input) => input.includes("checked="));
      assert.equal(periods.length, 3);
      assert.equal(selected.length, 1);
      assert.match(selected[0], /value="annual"/);
      assert.doesNotMatch(accountPage.body, /billing\/checkout/);
    }
    if (key === "/perfil") {
      assert.match(accountPage.body, /Cambiar contraseña/);
      assert.match(accountPage.body, /name="currentPassword"/);
      assert.match(accountPage.body, /name="confirmPassword"/);
      assert.match(accountPage.body, /href="\/recuperar"/);
      assert.ok(!accountPage.body.includes(after.password));
    }
  }
  assert.ok(
    (await visit("/resultados/" + attempt.id)).body.includes(snapshot.diagnostic[0].feedback.en),
  );

  async function checkHeader() {
    const header = (await visit("/")).body.match(/<header[^>]*>[\s\S]*?<\/header>/)?.[0];
    const bar = header.split("<dialog")[0];
    assert.match(bar, /href="\/mi-cuenta"/);
    assert.match(bar, /Mi cuenta/);
    const nav = bar.indexOf('<nav aria-label="Principal" class="site-nav">');
    assert.ok(nav > bar.indexOf('href="/mi-cuenta"'));
    assert.ok(bar.indexOf('class="header-items"') > nav);
    assert.match(bar, /site-header fixed inset-x-0 top-0/);
    assert.doesNotMatch(header, /Continuar|href="\/intentos\//);
    assert.match(bar, /Activar modo oscuro/);
    assert.match(bar, /Activar modo claro/);
  }
  await checkHeader();
  const db = globalThis.__politestTestAdapter;
  const panel = await visit("/mi-cuenta");
  assert.match(panel.body, /Tu semana/);
  assert.match(panel.body, /Ajustar duración/);
  assert.match(panel.body, /Progreso por tema/);
  if (snapshot.fields.studio) {
    assert.match(panel.body, /Informe semanal/);
    assert.match(panel.body, /Práctica sin conexión/);
    const plan = { route: "cambridge-a2-key", studyMinutes: "5", examDate: "" };
    assert.equal((await visit("/api/auth/study-plan", { ...plan, studyMinutes: "4" })).status, 400);
    assert.equal((await api("auth/study-plan", plan)).ok, true);
    const refreshed = await visit("/mi-cuenta");
    assert.match(refreshed.body, /aria-pressed="true"[^>]*>5(?:<!-- -->)? min/);
    const sheet = await api("attempts", { mode: "offline", topic: "g01" });
    const saved = await api("progress/offline", {
      id: sheet.id,
      version: sheet.v,
      answers: sheet.questions.map((q) => q.options[0].id),
    });
    assert.equal(saved.id, sheet.id);
    assert.equal((await visit("/resultados/" + sheet.id)).status, 200);
  }
  await checkPlusTopic(false);
  const topicPage = await visit("/practicar/present-perfect?tipo=translation&nivel=medium");
  assert.match(topicPage.body, /10 preguntas/);
  assert.doesNotMatch(topicPage.body, /g25-practice|g25-q01/);
  const focused = await api("attempts", {
    mode: "focus",
    topic: "g01",
    stage: "easy",
    format: "arrange",
  });
  assert.equal(focused.questions.length, 10);
  assert.ok(focused.questions.every((q) => q.tiles.length > q.slots && !q.accepted && !q.decoys));
  const focusedPage = await visit("/intentos/" + focused.id);
  assert.match(focusedPage.body, /Fichas disponibles/);
  assert.match(focusedPage.body, /aria-label="Principal"/);
  assert.match(focusedPage.body, /aria-label="Menú móvil"/);
  assert.equal(focusedPage.body.match(/<header\b/g)?.length, 1);
  assert.match(focusedPage.body, /Abrir temporizador/);
  await checkHeader();
  const pending = (await visit("/practicar")).body;
  assert.match(pending, /Sesión pendiente/);
  assert.ok(pending.includes('href="/intentos/' + focused.id + '"'));
  const finished = await api("attempts/" + focused.id + "/submit", { v: focused.v });
  const resultPage = (await visit("/resultados/" + finished.id + "?ver=blanco")).body;
  if (snapshot.challenges) {
    assert.ok(resultPage.includes(snapshot.challenges.labels.repair));
    assert.doesNotMatch(resultPage, /Subir a/);
    const follow = await api("attempts", { mode: "tune", attempt: finished.id });
    assert.equal(follow.questions.length, 3);
    await api("attempts/" + follow.id + "/submit", { v: follow.v });
  } else {
    assert.match(resultPage, /Subir a/);
  }
  await checkHeader();
  let [u] = await db.list("users", {});
  assert.equal(
    (await visit("/api/admin/tier", { id: u._id, tier: "plus", version: u.v })).status,
    403,
  );
  assert.equal(
    (await visit("/api/admin/submission", { id: inquiry.id, action: "read", version: 2 })).status,
    403,
  );
  assert.equal((await visit("/api/admin/payments", { enabled: true })).status, 403);
  assert.equal(
    (await visit("/api/admin/marketing", { action: "toggle", enabled: true })).status,
    403,
  );
  assert.equal((await visit("/api/marketing/daily")).status, 403);
  const profileLink = await visit("/ig/bio");
  assert.equal(profileLink.status, 302);
  assert.equal(profileLink.location, "/registro");
  assert.equal((await visit("/api/admin/prices", { amount: 199 })).status, 403);
  assert.equal((await visit("/api/admin/blog", { action: "publish" })).status, 403);
  assert.equal((await visit("/api/admin/export")).status, 403);
  assert.equal((await visit("/api/admin/backup")).status, 403);
  assert.equal(
    (await visit("/api/admin/site", { version: 1, changes: { guest: snapshot.fields.guest } }))
      .status,
    403,
  );
  assert.equal((await visit("/api/admin/cover", { image: "invalid" })).status, 403);
  assert.equal((await visit("/api/support", { message: "Consulta de prueba" })).status, 403);
  assert.equal((await visit("/api/billing/checkout", {})).status, 409);
  state = "Plus";
  u = await db.save(
    "users",
    {
      ...u,
      billing: {
        price: "price_fixture",
        product: "product_fixture",
        paidThrough: Date.now() + 86400000,
        verified: true,
        live: false,
        subscription: "sub_fixture",
        status: "active",
      },
    },
    u.v,
  );
  for (const path of [
    "/",
    "/mi-cuenta",
    "/mi-cuenta/suscripcion",
    "/gramatica/possessive-forms",
    "/simulacros/cambridge-opiniones",
  ])
    assert.equal((await visit(path)).status, 200);
  await checkPlusTopic(true);
  const mock = await api("attempts", { mode: "paper", slug: "cambridge-lectura-01", timed: true });
  assert.equal(mock.questions.length, 32);
  await checkHeader();
  assert.equal((await visit("/intentos/" + mock.id)).status, 200);
  state = "Cancelación programada";
  u = await db.save("users", { ...u, billing: { ...u.billing, ending: true } }, u.v);
  assert.ok((await visit("/mi-cuenta/suscripcion")).body.includes("Acceso hasta el"));
  await api("auth/logout", {});
  state = "Equipo";
  for (const page of ["/admin", "/admin/login"]) {
    const signIn = await visit(page);
    assert.equal(signIn.status, 200);
    assert.match(signIn.body, /Staff sign-in/);
    assert.equal(signIn.body.match(/<input[^>]+type="password"/g)?.length, 1);
    assert.match(signIn.body, /name="email"/);
  }
  const details = { email: u.email, password, next: "/admin", staff: true };
  assert.equal((await visit("/api/auth/login", details)).status, 403);
  u = await db.save("users", { ...u, role: "admin" }, u.v);
  assert.equal((await visit("/api/auth/login", { ...details, password: "wrong" })).status, 401);
  assert.equal((await api("auth/login", details)).next, "/admin");
  const [staffSession] = (await db.list("sessions", { owner: u._id })).filter(
    (row) => row.version === u.version,
  );
  await db.save("sessions", { ...staffSession, created: Date.now() - 11 * 60000 }, staffSession.v);
  assert.equal((await visit("/api/admin/backup")).status, 428);
  assert.equal((await visit("/api/admin/confirm", {})).status, 428);
  assert.equal((await visit("/api/auth/reauth", { password: "incorrect" })).status, 403);
  await api("auth/reauth", { password });
  assert.equal(await db.get("sessions", staffSession._id), null);
  await api("admin/confirm", {});
  const staffJar = new Map(jar);
  jar.clear();
  await api("auth/register", {
    eligible: "yes",
    terms: "yes",
    email: "new-student@example.test",
    name: "Test student",
    password,
    confirmPassword: password,
  });
  const studentJar = new Map(jar);
  const [student] = await db.list("users", { email: "new-student@example.test" });
  const switchSession = (cookies) => {
    jar.clear();
    for (const [name, value] of cookies) jar.set(name, value);
  };
  switchSession(staffJar);
  const signedIn = await visit("/admin/login");
  assert.ok([200, 307].includes(signedIn.status));
  assert.equal(signedIn.location, "/admin");
  assert.equal(
    (await visit("/api/admin/marketing", { action: "toggle", enabled: true, revision: 0 })).status,
    409,
  );
  await api("admin/marketing", {
    action: "lead",
    name: "Synthetic Academy",
    url: "https://centre.example",
    stage: "research",
    city: "Madrid",
    version: 0,
  });
  async function attachOriginals(id, files) {
    const originals = [];
    for (const data of files) {
      const digest = createHash("sha256").update(data).digest("hex");
      await db.insertMissing("marketing_sandbox_originals", [{ _id: digest, data, v: 1 }]);
      originals.push(digest);
    }
    const doc = await db.get("marketing_sandbox_drafts", id);
    await db.save("marketing_sandbox_drafts", { ...doc, originals }, doc.v);
    return originals;
  }
  const reel = await api("admin/marketing", {
    action: "draft",
    kind: "social",
    design: "reel",
    version: 0,
    title: "Test",
    card: "Test ___",
    a: "Example A",
    b: "Example B",
    c: "Example C",
    answer: "Example B",
    explanation: "Explicación de prueba",
    body: "Synthetic caption",
  });
  const videoUrl = "/api/marketing/reels/" + reel.id;
  assert.equal((await visit(videoUrl + "?ticket=fake")).status, 404);
  assert.equal((await visit(videoUrl + "?v=2")).status, 404);
  assert.equal((await visit("/api/marketing/instagram/" + reel.id)).status, 404);
  const video = await visit(videoUrl + "?v=1");
  assert.equal(video.status, 200);
  assert.ok(video.body.length < 4500000);
  assert.equal(video.body.subarray(4, 8).toString(), "ftyp");
  assert.ok(video.body.includes("avc1"));
  assert.ok(video.body.indexOf("moov") < video.body.indexOf("mdat"));
  const portion = await visit(videoUrl, null, "GET", "bytes=0-127");
  assert.equal(portion.status, 206);
  assert.deepEqual(portion.body, video.body.subarray(0, 128));
  assert.equal((await visit(videoUrl, null, "GET", "bytes=9000000-")).status, 416);
  const archivedVideo = Buffer.concat([video.body, Buffer.from("test")]);
  await attachOriginals(reel.id, [archivedVideo]);
  assert.deepEqual((await visit(videoUrl + "?v=2")).body, archivedVideo);
  assert.deepEqual((await visit(videoUrl, null, "GET", "bytes=-4")).body, Buffer.from("test"));
  switchSession(studentJar);
  assert.equal((await visit(videoUrl)).status, 404);
  switchSession(staffJar);
  for (const design of ["quiz", "fix", "rocket", "robot", "moon", ""]) {
    const { id } = await api("admin/marketing", {
      action: "draft",
      kind: "social",
      design,
      version: 0,
      title: "Reto de prueba",
      card: "Example ___",
      a: "A",
      b: "B",
      c: "C",
      answer: "B",
      explanation: "Explicación de prueba",
      body: "Pie de foto",
    });
    const url = "/api/marketing/instagram/" + id;
    const front = await visit(url);
    assert.equal(front.status, 200);
    assert.ok(Buffer.isBuffer(front.body));
    const back = await visit(url + "?slide=2");
    assert.equal(back.status, design ? 200 : 404);
    if (design) {
      assert.ok(Buffer.isBuffer(back.body));
      assert.ok(!front.body.equals(back.body));
    }
    if (design === "quiz") {
      const [digest] = await attachOriginals(id, [back.body, front.body]);
      assert.deepEqual((await visit(url)).body, back.body);
      assert.deepEqual((await visit(url + "?slide=2")).body, front.body);
      await db.save("marketing_sandbox_originals", { _id: digest, data: front.body }, 1);
      assert.equal((await visit(url)).status, 404);
    }
    assert.equal((await visit(url + "?slide=3")).status, 404);
    switchSession(studentJar);
    assert.equal((await visit(url)).status, 404);
    assert.equal((await visit(url + "?slide=2")).status, 404);
    switchSession(staffJar);
  }
  for (const path of [
    "/admin",
    "/admin/marketing",
    "/admin/blog",
    "/admin/blog/new",
    "/admin/blog/plan-ingles-a2-cuatro-semanas",
    "/admin/temario",
    "/admin/temario/g25",
    "/admin/simulacros/cambridge-lectura-01",
    "/admin/importar",
    "/admin/certificados",
    "/admin/simulacros",
    "/admin/ajustes",
    "/admin/precios",
    "/admin/ingresos",
    "/admin/ingresos?period=year&year=2026&filter=paid",
    "/admin/ingresos?period=custom&from=2026-03-01&to=2026-04-01&filter=all",
    "/admin/paginas/portada",
    "/admin/paginas/contacto",
    "/admin/paginas/gramatica",
    "/admin/paginas/cookies",
    "/admin/menus",
    "/admin/formularios",
    "/admin/envios",
    "/admin/alumnos",
    "/admin/paginas",
  ]) {
    const view = await visit(path);
    assert.equal(view.status, 200);
    assert.ok(view.body.includes("Administration"));
    if (path === "/admin/marketing") {
      assert.match(view.body, /Marketing is off/);
      assert.match(view.body, /Instagram Growth/);
      assert.match(view.body, /Sunday/);
      assert.match(view.body, /Saturday/);
      assert.match(view.body, /All Spain/);
      assert.match(view.body, /All levels/);
      assert.match(view.body, /role="switch" aria-checked="false"/);
      assert.match(view.body, /Sandbox/);
      assert.doesNotMatch(view.body, /PASSLY_MARKETING_OPENAI_KEY|CRON_SECRET/);
    }
    if (path === "/admin/precios") {
      assert.match(view.body, /Accept payments/);
      assert.match(view.body, /Price history/);
      assert.match(view.body, /Monthly prices/);
      for (const plan of ["juniors", "plus", "teacher"]) {
        for (const prefix of ["", "quarterly-", "annual-"]) {
          assert.ok(view.body.includes('name="' + prefix + plan + '"'));
        }
      }
      assert.match(view.body, /Discount codes/);
      assert.match(view.body, /role="switch"/);
    }
    if (path === "/admin/ajustes") {
      assert.match(view.body, /Change password/);
      assert.match(view.body, /Confirm new password/);
      assert.ok(!view.body.includes(u.password));
    }
    if (path === "/admin/paginas/portada") {
      for (const text of [
        "Guests",
        "Signed-in users",
        "Page sections",
        "FAQs",
        "Banner preview",
        "Publish changes",
      ])
        assert.ok(view.body.includes(text), text);
    }
    if (path === "/admin/paginas") {
      assert.match(view.body, /All pages|Contact/);
      assert.match(view.body, /href="\/admin\/paginas\/portada"/);
      assert.doesNotMatch(view.body, /href="\/admin\/portada"/);
    }
    if (path === "/admin/menus") assert.match(view.body, /Menu locations/);
    if (path === "/admin/formularios") {
      assert.match(view.body, /Notification email/);
      assert.match(view.body, /forms@example.test/);
      assert.match(view.body, /Preview success popup/);
    }
    if (path === "/admin/envios") assert.match(view.body, /learner@example.test/);
    if (path === "/admin/alumnos") {
      assert.match(view.body, /Student plan/);
      assert.match(view.body, /name="tier"/);
      assert.match(view.body, /Save access/);
    }
  }
  const update = await api("admin/prices", {
    kind: "plans",
    prices: { juniors: 315, plus: 425, teacher: 950 },
    version: 0,
  });
  const pricing = await visit("/precios");
  assert.match(pricing.body, /4,25 €/);
  if (snapshot.fields.classroom) assert.match(pricing.body, /9,50 €/);
  if (snapshot.fields.juniors) {
    assert.match(pricing.body, /3,15 €/);
    const filtered = await visit("/admin/temario?ruta=cambridge-starters&plan=juniors");
    assert.equal(filtered.status, 200);
    assert.ok(filtered.body.includes("cambridge-starters"));
    assert.ok(filtered.body.includes("/temario/jun-0-"));
    assert.ok(!filtered.body.includes("/temario/jun-1-"));
  }
  const restored = await api("admin/prices", {
    kind: "plans",
    prices: { juniors: 399, plus: 599, teacher: 1299 },
    version: update.version,
  });
  await api("admin/prices", {
    kind: "code",
    version: restored.version,
    code: "TRIAL42",
    amount: 199,
    active: true,
  });
  await db.save("users", {
    _id: "discount-test",
    role: "student",
    active: true,
    created: Date.now(),
    email: "discount-test@example.test",
    name: "Discount test",
    billing: {
      redemptions: [
        { code: "TRIAL42", created: Date.now(), amount: 199, subscription: "sub-test" },
      ],
    },
  });
  const filtered = await visit("/admin/alumnos?discount=TRIAL42");
  assert.match(filtered.body, /discount-test@example.test/);
  assert.match(filtered.body, /1,99 €/);
  assert.doesNotMatch(filtered.body, /new-student@example.test/);
  const without = await visit("/admin/alumnos?discount=*NONE");
  assert.doesNotMatch(without.body, /discount-test@example.test/);
  assert.match(without.body, /new-student@example.test/);
  const detail = await visit("/admin/envios/" + inquiry.id);
  assert.match(detail.body, /QA input/);
  assert.match(detail.body, /Retry notification/);
  await api("admin/submission", { id: inquiry.id, action: "read", version: 2 });
  const grant = await api("admin/tier", { id: student._id, version: student.v, tier: "plus" });
  const lookup = await visit("/admin/alumnos?email=new-student%40example.test");
  assert.match(lookup.body, /Plus · Full access/);
  assert.doesNotMatch(lookup.body, /practice@example.test/);
  switchSession(studentJar);
  state = "Plus manual";
  await checkPlusTopic(true);
  const benefit = await visit("/mi-cuenta/suscripcion");
  assert.match(benefit.body, /Plus de cortesía/);
  assert.doesNotMatch(
    benefit.body,
    /Periodo pagado|Acceso hasta el|5,99|tierChange|billing\/checkout/,
  );
  assert.doesNotMatch((await visit("/precios")).body, /billing\/checkout/);
  assert.match((await visit("/practicar")).body, /Solo temas Plus/);
  const extra = { mode: "paper", slug: "cambridge-opiniones" };
  const began = await api("attempts", extra);
  assert.ok(began.questions.length);
  switchSession(staffJar);
  const automatic = await api("admin/tier", {
    id: student._id,
    tier: "auto",
    version: grant.version,
  });
  switchSession(studentJar);
  assert.equal((await visit("/api/attempts", extra)).status, 403);
  assert.equal((await visit("/api/attempts/" + began.id)).status, 403);
  switchSession(staffJar);
  const paidStudent = await db.save(
    "users",
    { ...(await db.get("users", student._id)), billing: u.billing },
    automatic.version,
  );
  const restrict = { id: student._id, tier: "free", version: paidStudent.v };
  assert.equal((await visit("/api/admin/tier", restrict)).status, 409);
  const limited = await api("admin/tier", { ...restrict, confirmBilling: true });
  switchSession(studentJar);
  state = "Gratis manual";
  await checkPlusTopic(false);
  const limitedBilling = await visit("/mi-cuenta/suscripcion");
  assert.match(limitedBilling.body, /Acceso gratuito asignado/);
  assert.match(limitedBilling.body, /Reactivar y ver facturas/);
  switchSession(staffJar);
  await api("admin/tier", { id: student._id, tier: "auto", version: limited.version });
  state = "Equipo";
  const post = {
    _id: "qa-temp",
    title: "Artículo de prueba aislado",
    category: "estudio",
    exam: "general",
    art: "timer",
    body: "## Notas\nEjemplo.",
    excerpt: "Prueba",
    author: "Equipo",
    version: 0,
    action: "schedule",
    date: "2099-07-04T18:01",
  };
  const created = await api("admin/blog", post);
  assert.equal(created.version, 1);
  assert.doesNotMatch((await visit("/blog")).body, /qa-temp/);
  const sitemap = await visit("/sitemap.xml");
  assert.match(sitemap.body, /blog\/plan-ingles-a2-cuatro-semanas/);
  assert.doesNotMatch(sitemap.body, /qa-temp/);
  async function assertPrivatePost() {
    const hidden = await visit("/blog/qa-temp");
    assert.doesNotMatch(hidden.body, /Artículo de prueba aislado/);
    assert.ok(hidden.status === 404 || hidden.body.includes("NEXT_HTTP_ERROR_FALLBACK;404"));
  }
  await assertPrivatePost();
  await api("admin/blog", { ...post, version: created.version, action: "publish" });
  assert.match((await visit("/blog/qa-temp")).body, /Artículo de prueba aislado/);
  await api("admin/blog", { ...post, version: 2, action: "archive" });
  await assertPrivatePost();
  await db.remove("posts", { _id: "qa-temp" });
  jar.set("politest_admin_lang", "es");
  state = "Equipo ES";
  assert.match((await visit("/admin/alumnos")).body, /Guardar acceso/);
  assert.match((await visit("/admin/formularios")).body, /Correo de notificaciones/);
  const es = await visit("/admin/blog");
  assert.match(es.body, /Nuevo artículo/);
  assert.match(es.body, /Idioma del panel/);
  assert.match((await visit("/admin/temario")).body, /Crear desde plantilla/);
  jar.delete("politest_admin_lang");
  state = "Equipo";
  const { body } = await visit("/api/admin/export?id=g25");
  const pack = JSON.parse(body);
  pack.topic.title.es = "Ejemplo revisado";
  const raw = JSON.stringify(pack);
  const dry = await api("admin/preview", { raw, mode: "update" });
  const saved = await api("admin/commit", { raw, mode: "update", token: dry.token });
  assert.equal((await db.get("catalogues", "main")).lastImport, saved.id);
  await api("admin/workflow", { action: "undo", id: saved.id, version: 1 });
  if (snapshot.fields.classroom) {
    const copy = snapshot.fields.classroom;
    assert.ok((await visit("/admin/paginas/clases")).body.includes("Teacher plan"));
    jar.clear();
    await api("auth/register", {
      eligible: "yes",
      terms: "yes",
      email: "teacher@example.test",
      name: "Instructor",
      password,
      confirmPassword: password,
      teacher: true,
      next: "/profesores",
    });
    const teacherJar = new Map(jar);
    assert.equal((await visit("/api/classes/language", { language: "en" })).status, 403);
    const [teacher] = await db.list("users", { email: "teacher@example.test" });
    assert.equal((await visit("/api/classes/create", { name: "Test" })).status, 403);
    assert.ok((await visit("/precios")).body.includes("12,99"));
    switchSession(staffJar);
    await api("admin/tier", { id: teacher._id, tier: "teacher", version: teacher.v });
    switchSession(teacherJar);
    if (process.env.POLITEST_TEST_ALL_ROUTES === "1") {
      const paths = Object.values(snapshot.items).flatMap(({ live }) => {
        if (live?.kind === "lesson") return ["/gramatica/" + live.slug, "/practicar/" + live.slug];
        if (live?.kind === "paper") return ["/simulacros/" + live.slug];
        return [];
      });
      assert.equal(new Set(paths).size, paths.length);
      for (const path of paths) await checkCataloguePage(path);
      console.log("Checked full-access catalogue pages", paths.length);
    }
    const teacherHome = await visit("/profesores");
    assert.ok(teacherHome.body.includes(copy.newClass));
    if (copy.accountBack) assert.ok(teacherHome.body.includes(copy.accountBack));
    assert.equal((await visit("/api/admin/backup")).status, 403);
    assert.equal((await visit("/api/classes/language", { language: "fr" })).status, 422);
    const choices = await api("classes/options", {
      room: (await api("classes/create", { name: "Round picker" })).id,
      id: "g05",
    });
    assert.deepEqual(
      choices.options.easy.find((t) => t.format === "arrange").counts,
      [10, 10, 10, 10],
    );
    const createdRoom = await api("classes/create", { name: "Fixture classroom" });
    const room = await db.get("classes", createdRoom.id);
    const dashboard = "/profesores/" + room._id;
    assert.ok((await visit(dashboard)).body.includes(room.code));
    assert.ok((await visit(dashboard + "?nueva=1")).body.includes(copy.publish));
    const published = await api("classes/publish", {
      room: room._id,
      title: "Homework",
      tasks: [{ id: "g05", stage: "easy" }],
      feedback: "manual",
    });
    const assignment = await db.get("assignments", published.id);
    if (snapshot.fields.studio) {
      for (const tool of ["plan", "sheet", "present", "key"]) {
        const view = await visit(dashboard + "?tarea=" + assignment._id + "&material=" + tool);
        assert.equal(view.status, 200);
        assert.ok(view.body.includes(snapshot.fields.studio[tool]));
      }
      assert.ok(
        (await visit(dashboard + "?tarea=" + assignment._id + "&nueva=plantilla")).body.includes(
          "Homework",
        ),
      );
    }
    const panel = "/clase/" + room.code;
    const classroom = "classroom/" + room.code;
    const start = { action: "start", assignment: published.id, task: assignment.tasks[0].id };
    jar.clear();
    assert.ok((await visit("/clase")).body.includes(copy.studentCta));
    assert.ok((await visit(panel)).body.includes(copy.guestJoin));
    assert.equal((await visit("/api/" + classroom, start)).status, 403);
    const joined = await api(classroom, { action: "join", name: "Ana L" });
    assert.match(joined.pin, /^\d{8}$/);
    assert.ok((await visit(panel)).body.includes("Homework"));
    const guestJar = new Map(jar);
    const exercise = await api(classroom, start);
    const workPath = classroom + "/" + exercise.id;
    const workPage = panel + "/" + exercise.id;
    assert.match((await visit(workPage)).body, /Pregunta /);
    const work = await db.get("classWork", exercise.id);
    const draft = await api(
      workPath,
      { index: 0, value: work.questions[0].answer || "", v: 1 },
      "PATCH",
    );
    assert.deepEqual(draft.corrections, {});
    await api(workPath + "/submit", { v: draft.v });
    assert.ok((await visit(workPage)).body.includes(copy.waiting));
    const ownClassData = await visit("/api/" + classroom + "/export");
    assert.equal(ownClassData.status, 200);
    assert.match(ownClassData.body, /Ana L/);
    assert.doesNotMatch(ownClassData.body, /pinHash|accepted|corrections|password/);
    switchSession(studentJar);
    assert.equal((await visit("/api/classes/export?room=" + room._id)).status, 403);
    await api(classroom, { action: "join", name: "Sam C" });
    assert.ok((await visit("/mi-cuenta/clases")).body.includes("Fixture classroom"));
    assert.equal((await visit("/api/" + workPath, { v: 2 }, "PATCH")).status, 404);
    assert.doesNotMatch((await visit(panel)).body, /Ana L\./);
    jar.clear();
    const registration = await visit("/registro?next=" + encodeURIComponent(panel));
    checkSignup(registration);
    assert.ok(registration.body.includes(copy.enterName));
    const learner = await api("auth/register", {
      eligible: "yes",
      terms: "yes",
      email: "class-learner@example.test",
      name: "Paz R.",
      password,
      confirmPassword: password,
      next: panel,
    });
    assert.equal(learner.next, panel);
    assert.ok((await visit(panel)).body.includes(copy.accountJoin));
    const linked = await api(classroom, { action: "join", name: "Paz R." });
    assert.equal(linked.pin, undefined);
    const personalWork = await api(classroom, start);
    assert.notEqual(personalWork.id, exercise.id);
    await api(classroom + "/" + personalWork.id + "/submit", { v: 1 });
    assert.match((await visit("/mi-cuenta/clases")).body.replaceAll("<!-- -->", ""), /1\/1/);
    assert.ok((await visit(panel)).body.includes(personalWork.id));
    const exported = await api("progress?export=1");
    assert.ok(exported.acceptance.at);
    assert.equal(exported.classes[0].student, "Paz R.");
    assert.doesNotMatch(JSON.stringify(exported), /Sam C|Ana L|pinHash|password/);
    switchSession(teacherJar);
    const report = await visit(dashboard);
    assert.match(report.body, /Ana L\./);
    assert.match(report.body, /Paz R\./);
    assert.doesNotMatch(report.body, /new-student@example.test|class-learner@example.test|pinHash/);
    if (snapshot.fields.studio) {
      const studio = snapshot.fields.studio;
      assert.ok(report.body.includes(studio.follow));
      const repeat = await visit(dashboard + "?tarea=" + published.id + "&nueva=refuerzo");
      assert.ok(repeat.body.includes(studio.follow));
      assert.ok(!repeat.body.includes("pinHash"));
    }
    const studentId = work.student;
    assert.ok((await visit(dashboard + "?alumno=" + studentId)).body.includes(copy.response));
    const csv = await visit("/api/classes/export?room=" + room._id);
    assert.match(csv.body, /Ana L\./);
    assert.doesNotMatch(csv.body, /@example.test/);
    if (snapshot.fields.teacherEnglish) {
      const en = snapshot.fields.teacherEnglish;
      await api("classes/language", { language: "en" });
      const englishDashboard = await visit("/profesores");
      assert.ok(englishDashboard.body.includes(en.dashboard));
      assert.ok(englishDashboard.body.includes(en.language));
      if (en.accountBack) assert.ok(englishDashboard.body.includes(en.accountBack));
      assert.ok((await visit(dashboard)).body.includes(en.register));
      assert.ok((await visit(dashboard + "?nueva=1")).body.includes(en.choose));
      assert.ok((await visit(dashboard + "?alumno=" + studentId)).body.includes(en.response));
      assert.ok((await visit(dashboard + "?material=plan")).body.includes(en.studio_plan));
      const englishCsv = await visit("/api/classes/export?room=" + room._id);
      assert.ok(englishCsv.body.includes(en.roomName));
      assert.ok(englishCsv.body.includes(room.name));
      const savedTeacher = await db.get("users", teacher._id);
      assert.equal(savedTeacher.teacherLanguage, "en");
      assert.equal(savedTeacher.preference, teacher.preference);
      switchSession(guestJar);
      assert.ok((await visit(workPage)).body.includes(copy.waiting));
      switchSession(teacherJar);
      await api("classes/language", { language: "es" });
      assert.ok((await visit(dashboard)).body.includes(copy.register));
    }
    await api("classes/assignment", {
      room: room._id,
      assignment: published.id,
      action: "release",
    });
    switchSession(guestJar);
    assert.ok((await visit(workPage)).body.includes(copy.response));
    if (snapshot.adventures?.weekly?.teacher) {
      const { mysteryLibrary } = await import("../src/lib/classroom/assignments.js");
      const { juniorRoutes } = await import("../src/lib/learning/juniors.js");
      const { items, label } = await mysteryLibrary(
        juniorRoutes.map((id) => ({ id })),
        "es",
      );
      assert.equal(items.length, Object.values(snapshot.adventures.weekly.cases).flat().length);
      const payload = {
        room: room._id,
        title: "Class mysteries",
        tasks: items.slice(0, 50).map(({ id, hash }) => ({ id, hash })),
        feedback: "immediate",
      };
      switchSession(studentJar);
      assert.equal((await visit("/api/classes/publish", payload)).status, 403);
      switchSession(teacherJar);
      const builder = await visit(dashboard + "?nueva=1");
      assert.ok(builder.body.includes(label));
      const selected = await api("classes/publish", payload);
      const list = await db.get("assignments", selected.id);
      assert.equal(list.tasks.length, payload.tasks.length);
      switchSession(guestJar);
      for (const task of list.tasks) {
        const episode = snapshot.adventures.weekly.cases[task.route][task.caseIndex];
        const started = await api(classroom, {
          action: "start",
          assignment: selected.id,
          task: task.id,
        });
        const url = classroom + "/" + started.id;
        const saved = await db.get("classWork", started.id);
        assert.equal(saved.story.title, episode.title);
        const page = await visit(panel + "/" + started.id);
        assert.ok(page.body.includes(snapshot.adventures.weekly.labels.badge));
        assert.ok(!page.body.includes(episode.ending));
        let version = saved.v;
        for (const [index, q] of saved.questions.entries()) {
          const answer = gameAnswer(q);
          const state = await api(url, { index, commit: true, value: answer, v: version }, "PATCH");
          assert.equal(state.story.clues.length, Math.min(3, index + 1));
          version = state.v;
          if (index < 3) {
            version = (await api(url, { index, nextIndex: index + 1, v: version }, "PATCH")).v;
          }
        }
        await api(url + "/submit", { v: version });
        const result = await visit(panel + "/" + started.id);
        assert.ok(result.body.includes(snapshot.adventures.weekly.labels.solved));
        assert.equal((await db.get("classWork", started.id)).score.correct, 4);
      }
      switchSession(teacherJar);
      assert.ok((await visit(dashboard + "?tarea=" + selected.id)).body.includes(payload.title));
    }
    switchSession(staffJar);
  }
  if (snapshot.fields.forms.items.some((form) => form.id === "derechos")) {
    assert.equal((await visit("/formularios/derechos")).status, 200);
  }
  const backup = await api("admin/backup");
  assert.equal(backup.revisions.length, snapshot.revisions.length);
  assert.deepEqual(backup.fields, snapshot.fields);
  assert.deepEqual(backup.adventures, snapshot.adventures);
  assert.equal(backup.users, undefined);
  const { version } = await api("admin/site", {
    version: 1,
    changes: {
      guest: { ...backup.fields.guest, heading: "Sample guest banner" },
      member: { ...backup.fields.member, heading: "Sample member banner" },
    },
  });
  assert.equal(version, 2);
  const memberPage = await visit("/?qa-temp=member");
  assert.match(memberPage.body, /Sample member banner/);
  assert.doesNotMatch(memberPage.body, /Sample guest banner/);
  await api("auth/logout-all", {});
  switchSession(staffJar);
  assert.equal((await visit("/api/progress")).status, 401);
  jar.clear();
  const guestPage = await visit("/?qa-temp=guest");
  assert.match(guestPage.body, /Sample guest banner/);
  assert.doesNotMatch(guestPage.body, /Sample member banner/);
  if (visual) await (await import("./visual.mjs")).writeReview(pages);

  assert.equal((await visit("/api/" + path)).status, 404);
  if (snapshot.adventures) {
    for (const [route, chapters] of Object.entries(snapshot.adventures.levels)) {
      const page = await visit("/juniors?ruta=" + route);
      assert.ok(page.body.includes("dino-trail"));
      assert.ok(page.body.includes("dino-welcome"));
      const games = chapters.map((_, stop) => ({ mode: "adventure", route, stop }));
      if (snapshot.adventures.weekly) {
        assert.ok(page.body.includes("case-hub"));
        games.push({ mode: "mystery", route });
      }
      for (const game of games) {
        const play = await api("attempts", game);
        assert.ok(play.casual && !play.team);
        const view = await visit("/intentos/" + play.id);
        assert.ok(view.body.includes("dino-playboard"));
        if (game.mode === "mystery") {
          assert.ok(view.body.includes("case-book"));
          assert.deepEqual(play.story.clues, []);
          assert.equal(play.questions[3].prompt, undefined);
          assert.equal((await api("attempts", game)).id, play.id);
        }
        const item = play.questions[0];
        assert.equal(item.answer, undefined);
        assert.equal(item.model, undefined);
        assert.equal(item.accepted, undefined);
        assert.deepEqual(play.corrections, {});
        const stored = await globalThis.__politestTestAdapter.get("attempts", play.id);
        let v = play.v;
        for (const [index, q] of stored.questions.entries()) {
          const value = gameAnswer(q);
          const graded = await api(
            "attempts/" + play.id,
            { index, v, value, commit: true },
            "PATCH",
          );
          assert.notEqual(graded.corrections[q.id].correct, false);
          v = graded.v;
          if (game.mode === "mystery" && index < 3) {
            assert.equal(graded.story.clues.length, index + 1);
            const moved = await api(
              "attempts/" + play.id,
              { index, v, nextIndex: index + 1 },
              "PATCH",
            );
            v = moved.v;
            assert.equal(moved.index, index + 1);
          }
        }
        await api("attempts/" + play.id + "/submit", { v });
        assert.ok((await visit("/resultados/" + play.id)).body.includes("dino-recap"));
        if (game.mode === "mystery") assert.ok((await api("attempts", game)).submitted);
      }
      const returned = await visit("/juniors?ruta=" + route);
      assert.ok(returned.body.includes("dino-postcard"));
    }
  }
  if (process.env.POLITEST_TEST_CYCLES === "1") {
    assert.ok(snapshot.adventures?.weekly, "A private weekly adventure snapshot is required.");
    const { testMysteryCycles } = await import("../tests/mystery-cycles.js");
    await testMysteryCycles({ api, visit, db, gameAnswer, switchSession });
  }
  console.log("Compiled student routes OK");
} catch (error) {
  console.error(
    error.message.slice(0, 250),
    error.stack?.split("\n").find((line) => line.includes("test-routes.mjs:")),
  );
  process.exitCode = 1;
} finally {
  await app.close();
}
