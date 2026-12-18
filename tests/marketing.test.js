import test from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { command, dashboard, runDaily, schedule } from "../src/lib/marketing/service.js";
import {
  control,
  collection,
  connections,
  counters,
  reserve,
  settle,
  periods,
} from "../src/lib/marketing/control.js";
import { generate } from "../src/lib/marketing/assistant.js";
import { exams, target } from "../src/lib/marketing/targeting.js";
import { instagram, shareable } from "../src/lib/marketing/instagram.js";
import { review } from "../src/lib/marketing/records.js";
import { publicPosts } from "../src/lib/blog/posts.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";

const challenge = {
  title: "Ejemplo",
  body: "Prueba",
  summary: "Example",
  card: "Texto ___",
  answer: "one",
  explanation: "Explicación",
  a: "one",
  b: "two",
  c: "three",
};

const admin = { role: "admin", _id: "admin-fixture" };
const env = {
  VERCEL_ENV: "production",
  PASSLY_MARKETING_OPENAI_KEY: "private-fixture",
  CRON_SECRET: "test-scheduler",
  RESEND_API_KEY: "mock",
  RESEND_FROM_EMAIL: "company@example.test",
};
const now = Date.parse("2027-01-04T09:00:00Z");
const day = 86400000;
const call = (body) => command(admin, body, env, now);
const launch = () => call({ action: "toggle", enabled: true, revision: 0 });
const lead = {
  action: "lead",
  name: "Centre",
  url: "https://example.test/course",
  city: "Madrid",
  stage: "demo",
  version: 0,
  next: "2027-01-04",
  email: "director@example.test",
  permission: "Demo requested in person",
  notes: "private notes",
};
function setup() {
  const db = testStore({ empty: true });
  globalThis.__politestTestAdapter = db;
  return db;
}
const response = (answer, extra = []) =>
  Response.json({
    status: "completed",
    usage: { input_tokens: 1000, output_tokens: 100 },
    output: [...extra, { type: "message", content: [{ type: "output_text", text: answer }] }],
  });
const fail = (status) => ({ status });

test("admin only, production only, disabled by default, no live connections in demo", async () => {
  const db = setup();
  for (const role of ["student", "reviewer", "editor", "support", "billing", null]) {
    await assert.rejects(command({ role }, { action: "lead" }, env), fail(403));
    await assert.rejects(dashboard({ role }, env), fail(403));
  }
  assert.equal((await control(env)).enabled, false);
  assert.deepEqual(await runDaily(env, now), { state: "off" });
  assert.deepEqual(await db.list("settings"), []);
  assert.equal(connections({ ...env, POLITEST_DEMO: "1" }).live, false);
  assert.equal(connections({ ...env, POLITEST_DISABLE_EXTERNAL: "1" }).ai, false);
  await assert.rejects(
    command(
      admin,
      { action: "toggle", revision: 0, enabled: true },
      { ...env, VERCEL_ENV: "preview" },
    ),
    fail(409),
  );
  await assert.rejects(call({ action: "generate", kind: "article" }), fail(409));
  await launch();
  assert.equal((await control({})).enabled, false);
  await assert.rejects(launch(), fail(409));
  await call({ action: "pause", paused: true, revision: 0 });
  await assert.rejects(generate({ kind: "social" }, env, now), fail(409));
  await call({ action: "toggle", enabled: false, revision: 0 });
  assert.equal((await control(env)).enabled, false);
  assert.doesNotMatch(
    JSON.stringify(await dashboard(admin, env, now)),
    /private-fixture|test-scheduler/,
  );
});

test("concurrent holds enforce both budgets, settle once and reset at Madrid midnight", async () => {
  setup();
  await launch();
  const prefs = { ...(await control(env)), action: "preferences", daily: 4, monthly: 4 };
  await assert.rejects(call({ ...prefs, monthly: 1001 }), fail(422));
  await assert.rejects(call({ ...prefs, domains: "http://localhost/" }), fail(422));
  await call(prefs);
  const calls = await Promise.allSettled([1, 2, 3].map(() => reserve("article", env, now)));
  assert.equal(calls.filter((c) => c.status === "fulfilled").length, 2);
  assert.equal(calls.filter((c) => c.status === "rejected").length, 1);
  await assert.rejects(reserve("social", env, now + day), fail(409));
  await settle(calls[0].value, 1200, 0, env);
  await settle(calls[0].value, 1200, 0, env);
  const c = await control(env);
  assert.equal(c.usage.spent, 21200);
  assert.equal(counters(c, now + day).today, 0);
  assert.equal(counters(c, now + 7 * day).articles, 0);
  await assert.rejects(reserve("article", env, now), fail(409));
  assert.equal(periods(Date.parse("2027-01-31T23:01:00Z")).day, "2027-02-01");
  assert.equal(counters(c, now + 31 * day).spent, 0);
});

test("one scheduled run per day with verified web sources, no personal data and no deliveries", async () => {
  const db = setup();
  await launch();
  await call(lead);
  let requests = 0;
  const mock = async (url, options) => {
    requests++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.doesNotMatch(
      options.body,
      /director@|private notes|requested in person|private-fixture/,
    );
    const context = JSON.parse(body.input);
    assert.equal(context.area, "Toda España");
    assert.deepEqual(context.exams, exams);
    if (!body.tools) {
      assert.equal(body.text.format.strict, true);
      return response(
        JSON.stringify({
          ...challenge,
          title: "Asunto",
          body: "Prueba",
          summary: "Private summary",
          card: "Reto",
        }),
      );
    }
    assert.equal(body.max_tool_calls, 1);
    return response(
      "Found | https://school.example/page | Bilbao | B2\nDuplicate | https://school.example/page | Bilbao | B2\nOther | https://other.test/ | Vigo | Unsourced\nBad | javascript:bad | Vigo | Invalid",
      [{ type: "web_search_call", action: { sources: [{ url: "https://school.example/page" }] } }],
    );
  };
  const run = await Promise.all([runDaily(env, now, mock), runDaily(env, now, mock)]);
  assert.deepEqual(run.map((r) => r.state).sort(), ["done", "duplicate"]);
  const view = await dashboard(admin, env, now);
  assert.equal(view.drafts[0].state, "draft");
  assert.equal(view.drafts[0].kind, "email");
  assert.equal(view.usage.prospects, 1);
  assert.equal(view.usage.spent, 13600);
  assert.equal(view.drafts.find((d) => d.kind === "social").summary, "Private summary");
  assert.equal(view.leads.length, 2);
  assert.equal(view.leads.find((l) => l.source === "web").permission, "");
  assert.equal(view.leads.find((l) => l.source === "web").city, "Bilbao");
  assert.equal(requests, 3);
  assert.deepEqual(schedule(view.config, now + 2 * day), ["article", "social"]);
  assert.deepEqual(schedule({ ...view.config, expansion: true }, now + 3 * day), [
    "research",
    "email",
  ]);
  await runDaily(env, now + 3 * day, mock);
  assert.equal(requests, 3);
  await runDaily(env, now + 4 * day, mock);
  assert.equal((await db.list(collection("drafts", env))).length, 3);
  assert.deepEqual(await db.list("posts"), []);
  assert.equal((await dashboard(admin, env, now + 4 * day)).runs[0].tasks[1].gross, 0);
});

test("failed responses do not disclose provider details and unknown usage keeps its reservation", async () => {
  setup();
  await launch();
  const bad = async () => new Response("secret", { status: 429 });
  await assert.rejects(generate({ kind: "assistant" }, env, now, bad), {
    message: "OpenAI · HTTP 429",
  });
  assert.equal((await control(env)).usage.spent, 0);
  await assert.rejects(
    generate({ kind: "assistant" }, env, now, async () => {
      throw Error("secret");
    }),
    fail(502),
  );
  assert.equal((await control(env)).usage.spent, 20000);
  const result = await generate({ kind: "assistant", brief: "ideas" }, env, now, async () =>
    response("A"),
  );
  assert.equal(result.answer, "A");
  assert.equal((await runDaily(env, now, bad)).state, "attention");
  await call({ action: "pause", paused: true });
  assert.equal((await runDaily(env, now + day, bad)).state, "done");
});

test("customer email requires permission, approval, confirmation and single delivery", async () => {
  setup();
  const { id } = await call({ ...lead, permission: "" });
  const email = {
    action: "draft",
    kind: "email",
    title: "Subject",
    body: "Test",
    lead: id,
    version: 0,
  };
  await assert.rejects(call(email), fail(409));
  await assert.rejects(call({ ...lead, url: "http://127.0.0.1/" }), fail(422));
  await call({ ...lead, id, version: 1 });
  await assert.rejects(
    call({ ...lead, id, version: 2, email: "different@example.test" }),
    fail(422),
  );
  const draft = await call(email);
  const send = { action: "send", id: draft.id, confirmed: true, recipient: lead.email, version: 1 };
  await assert.rejects(call(send), fail(422));
  await call({ ...send, action: "approve" });
  send.version = 2;
  await assert.rejects(call(send), fail(409));
  await launch();
  await assert.rejects(call({ ...send, confirmed: false }), fail(422));
  await assert.rejects(call({ ...send, recipient: "other@example.test" }), fail(409));
  const noMail = { ...env, RESEND_API_KEY: "" };
  await assert.rejects(command(admin, send, noMail, now), fail(409));
  const { compose } = await command(admin, { ...send, action: "compose" }, noMail, now);
  assert.equal(compose.to, lead.email);
  assert.match(compose.text, /BAJA/);
  assert.equal((await dashboard(admin, noMail, now)).drafts[0].state, "approved");
  let sent = 0;
  const mock = async (message) => {
    assert.equal(message.to, lead.email);
    assert.match(message.text, /BAJA/);
    sent++;
    return true;
  };
  const sends = await Promise.allSettled([1, 2].map(() => review(admin, send, env, now, mock)));
  assert.equal(sends.filter((s) => s.status === "fulfilled").length, 1);
  assert.equal(sent, 1);
  const second = await call(email);
  await call({ action: "approve", id: second.id, version: 1 });
  await call({ ...lead, id, version: 2, stage: "blocked" });
  await assert.rejects(review(admin, { ...send, id: second.id }, env, now, mock), fail(409));
  assert.equal(sent, 1);
});

test("editorial transfer saves a private draft, edits invalidate approval and referrals use live receipts", async () => {
  const db = setup();
  const article = { action: "draft", kind: "article", version: 0, title: "Test", body: "Fixture" };
  const { id } = await call(article);
  await call({ action: "approve", id, version: 1 });
  await call({ ...article, id, version: 2, body: "Edited" });
  await assert.rejects(call({ action: "blog", id, version: 3 }), fail(422));
  await call({ action: "approve", id, version: 3 });
  const { post } = await call({ action: "blog", id, version: 4 });
  assert.equal((await db.get("posts", post)).body, "Edited");
  assert.deepEqual(await publicPosts(now), []);
  await call({ action: "archive", id, version: 5 });
  await db.save("settings", { _id: "pricing", codes: [{ code: "TRIAL42", active: true }] });
  await call({ action: "partner", name: "Teacher", code: "TRIAL42", version: 0, rate: 10 });
  for (const [i, live] of [true, true, false].entries()) {
    await db.save("receipts", {
      _id: String(i),
      created: now,
      live,
      currency: "eur",
      amount: 200,
      owner: "private-account",
      discount: "TRIAL42",
    });
  }
  const data = await dashboard(admin, env, now);
  assert.equal(data.stats.gross, 400);
  assert.equal(data.stats.buyers, 1);
  assert.equal(data.stats.partners[0].commission, 40);
  assert.doesNotMatch(JSON.stringify(data), /private-account/);
});

test("blog drafts survive editorial restore without private marketing or referral records", async () => {
  const db = testStore();
  globalThis.__politestTestAdapter = db;
  const article = await call({
    action: "draft",
    kind: "article",
    title: "Prueba",
    body: "Synthetic article",
    version: 0,
  });
  await call({ action: "approve", id: article.id, version: 1 });
  const { post } = await call({ action: "blog", id: article.id, version: 2 });
  await call(lead);
  const template = await call({
    action: "draft",
    kind: "template",
    version: 0,
    title: "Subject",
    body: "Private email example",
  });
  await call({ action: "approve", id: template.id, version: 1 });
  await assert.rejects(
    call({ action: "send", id: template.id, version: 2, confirmed: true }),
    fail(422),
  );
  const backup = await exportContent(admin);
  assert.doesNotMatch(
    JSON.stringify(backup),
    /Private email example|director@example.test|private-fixture/,
  );
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(backup);
  const restored = await globalThis.__politestTestAdapter.get("posts", post);
  assert.equal(restored.state, "draft");
  assert.equal(restored.body, "Synthetic article");
  assert.equal((await dashboard(admin, env, now)).leads.length, 0);
});

test("the nationwide campaign rotates regions and all seven exams without resetting on Monday", async () => {
  const db = setup();
  const settings = await control(env);
  assert.equal(settings.city, "");
  assert.equal(settings.focus, "");
  const regions = new Set(
    [0, 1, 2, 3].flatMap((i) => target(settings, "research", i).priorityRegions),
  );
  assert.equal(regions.size, 19);
  assert.ok(regions.has("Canarias") && regions.has("Melilla"));
  assert.equal(exams.length, 7);
  await launch();
  for (const kind of ["article", "social"]) {
    const seen = [];
    const designs = [];
    for (let i = 0; i < 7; i++) {
      const current = now + i * 7 * day;
      await generate({ kind }, env, current, async (url, opts) => {
        const payload = JSON.parse(opts.body);
        const { focus, audience, design } = JSON.parse(payload.input);
        if (kind === "social") {
          designs.push(design);
          assert.ok(payload.text.format.schema.required.includes("answer"));
          assert.equal(
            payload.text.format.schema.required.includes("a"),
            design === "quiz" || design === "reel",
          );
        }
        seen.push(focus);
        if (/Movers|Starters|Flyers/.test(focus)) assert.match(audience, /Familias/);
        return response(JSON.stringify(challenge));
      });
    }
    assert.deepEqual(new Set(seen), new Set(exams));
    if (kind === "social")
      assert.deepEqual(designs, ["robot", "reel", "quiz", "reel", "fix", "reel", "moon"]);
  }
  assert.equal((await db.list("posts")).length, 0);
});

test("saved pilot targeting upgrades without changing the budget and manual narrowing remains optional", async () => {
  const db = setup();
  const defaults = await control(env);
  delete defaults.targetingVersion;
  await db.save("settings", { ...defaults, city: "Sevilla", focus: "B2 First", daily: 39 });
  const initial = await control(env);
  assert.equal(initial.daily, 39);
  assert.equal(initial.city, "");
  assert.equal(initial.focus, "");
  assert.equal(initial.enabled, false);
  await call({ ...initial, action: "preferences", city: "Sevilla", focus: "B2 First" });
  const narrowed = await control(env);
  assert.equal(narrowed.city, "Sevilla");
  assert.equal(target(narrowed, "article", 4).focus, "B2 First");
  await call({ ...narrowed, action: "preferences", city: "", focus: "" });
  assert.equal((await control(env)).city, "");
});

test("Instagram stays disconnected without credentials and never posts through approval alone", async () => {
  const db = setup();
  const connected = {
    ...env,
    PASSLY_INSTAGRAM_USER_ID: "12345",
    PASSLY_INSTAGRAM_TOKEN: "fake-token",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
  };
  await launch();
  const { id } = await call({
    action: "draft",
    kind: "social",
    version: 0,
    title: "Ejemplo",
    card: "Test",
    body: "Caption",
  });
  const req = { id, action: "instagram", confirmed: true, version: 1 };
  await assert.rejects(instagram(admin, req, connected, now), fail(422));
  await call({ id, action: "approve", version: 1 });
  req.version = 2;
  await assert.rejects(call(req), fail(409));
  await assert.rejects(instagram(admin, { ...req, confirmed: false }, connected, now), fail(422));
  let ticket;
  const paths = [];
  const fetcher = async (url, opts) => {
    paths.push(new URL(url).pathname);
    assert.equal(opts.headers.Authorization, "Bearer fake-token");
    if (url.endsWith("/media")) {
      const body = JSON.parse(opts.body);
      assert.equal(body.caption, "Caption");
      ticket = new URL(body.image_url).searchParams.get("ticket");
      const doc = await db.get(collection("drafts", env), id);
      assert.ok(shareable(doc, ticket, now));
      assert.ok(!shareable(doc, ticket, now + 600001));
      assert.ok(!shareable(doc, "no", now));
      assert.doesNotMatch(
        JSON.stringify(await dashboard(admin, connected, now)),
        new RegExp(ticket + "|fake-token"),
      );
      return Response.json({ id: "123" });
    }
    if (opts.method === "GET") return Response.json({ status_code: "FINISHED" });
    assert.equal(JSON.parse(opts.body).creation_id, "123");
    return Response.json({ id: "456" });
  };
  await instagram(admin, req, connected, now, fetcher);
  await assert.rejects(instagram(admin, req, connected, now, fetcher), fail(409));
  assert.equal(paths.length, 3);
  const saved = await db.get(collection("drafts", env), id);
  assert.equal(saved.state, "posted");
  assert.equal(shareable(saved, ticket, now), false);
  assert.equal(saved.ticket, undefined);
});

test("English summaries never leak into blog drafts or survive changes to Spanish text", async () => {
  const db = setup();
  await launch();
  const mock = async () =>
    response(JSON.stringify({ title: "Título", body: "Texto", summary: "Private approval note" }));
  const { id } = await generate({ kind: "article" }, env, now, mock);
  await call({ id, action: "approve", version: 1 });
  assert.deepEqual(await db.list("posts"), []);
  const { post } = await call({ id, action: "blog", version: 2 });
  const saved = await db.get("posts", post);
  assert.equal(saved.exam, "b1");
  assert.equal(saved.state, "draft");
  assert.doesNotMatch(JSON.stringify(saved), /Private approval note/);
  const second = await generate({ kind: "article" }, env, now, mock);
  await call({
    id: second.id,
    action: "draft",
    version: 1,
    kind: "article",
    title: "Otro título",
    body: "Nuevo",
  });
  assert.equal((await db.get(collection("drafts", env), second.id)).summary, "");
});

test("quiz options and answers stay together through editing and review", async () => {
  const db = setup();
  const draft = { ...challenge, kind: "social", design: "quiz", action: "draft", version: 0 };
  await assert.rejects(call({ ...draft, b: "ONE" }), fail(422));
  await assert.rejects(call({ ...draft, answer: "missing" }), fail(422));
  await assert.rejects(call({ ...draft, explanation: "" }), fail(422));
  await assert.rejects(call({ ...draft, design: "unknown" }), fail(422));
  const { id } = await call(draft);
  await call({ id, action: "approve", version: 1 });
  await call({ ...draft, id, version: 2, answer: "two" });
  const doc = await db.get(collection("drafts", env), id);
  assert.equal(doc.state, "draft");
  assert.equal(doc.answer, "two");
  assert.deepEqual(doc.options, ["one", "two", "three"]);
  assert.equal((await control(env)).enabled, false);
});

test("only the reviewed carousel is published, both slides in order, with one caption", async () => {
  const db = setup();
  const connected = {
    ...env,
    PASSLY_INSTAGRAM_USER_ID: "12345",
    PASSLY_INSTAGRAM_TOKEN: "fake",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
  };
  await launch();
  const { id } = await generate({ kind: "social" }, env, now, async () =>
    response(JSON.stringify(challenge)),
  );
  await call({ action: "approve", id, version: 1 });
  const req = { id, version: 2, confirmed: true };
  const posts = [];
  const mock = async (url, opts) => {
    if (opts.method === "GET") return Response.json({ status_code: "FINISHED" });
    const body = JSON.parse(opts.body);
    posts.push(body);
    if (body.image_url) {
      const params = new URL(body.image_url).searchParams;
      assert.equal(params.get("slide"), String(posts.length));
      assert.ok(shareable(await db.get(collection("drafts", env), id), params.get("ticket"), now));
      assert.equal(body.is_carousel_item, true);
      assert.equal(body.caption, undefined);
    }
    return Response.json({ id: String(posts.length) });
  };
  await instagram(admin, req, connected, now, mock);
  assert.equal(posts.length, 4);
  assert.deepEqual(posts[2], {
    media_type: "CAROUSEL",
    children: ["1", "2"],
    caption: (await db.get(collection("drafts", env), id)).body,
  });
  assert.deepEqual(posts[3], { creation_id: "3" });
  assert.equal((await db.get(collection("drafts", env), id)).state, "posted");
});

test("a failed second slide revokes access and leaves the carousel unpublished", async () => {
  const db = setup();
  await launch();
  const { id } = await call({
    ...challenge,
    action: "draft",
    design: "fix",
    kind: "social",
    version: 0,
  });
  await call({ id, action: "approve", version: 1 });
  const connected = {
    ...env,
    PASSLY_INSTAGRAM_USER_ID: "12345",
    PASSLY_INSTAGRAM_TOKEN: "fake",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
  };
  let media = 0;
  await assert.rejects(
    instagram(admin, { id, version: 2, confirmed: true }, connected, now, async (url, opts) => {
      if (opts.method === "GET")
        return Response.json({ status_code: media === 2 ? "ERROR" : "FINISHED" });
      assert.ok(url.endsWith("/media"));
      return Response.json({ id: String(++media) });
    }),
    fail(502),
  );
  const saved = await db.get(collection("drafts", env), id);
  assert.equal(media, 2);
  assert.equal(saved.state, "approved");
  assert.equal(saved.ticket, undefined);
});

test("Reels have a single blank, an exact answer, five distinct hashtags and a private summary", async () => {
  const db = setup();
  const draft = { ...challenge, action: "draft", kind: "social", design: "reel", version: 0 };
  await assert.rejects(call({ ...draft, card: "No gap" }), fail(422));
  await assert.rejects(call({ ...draft, card: "___ and ___" }), fail(422));
  await assert.rejects(call({ ...draft, answer: "unknown" }), fail(422));
  await assert.rejects(call({ ...draft, body: "#1 #2 #3 #4 #5 #6" }), fail(422));
  await assert.rejects(generate(draft, env, now), fail(409));
  await launch();
  const { id } = await generate({ kind: "social", design: "reel" }, env, now, async (url, opts) => {
    const payload = JSON.parse(opts.body);
    assert.equal(JSON.parse(payload.input).design, "reel");
    assert.match(payload.instructions, /sin revelar la respuesta/);
    assert.ok(payload.text.format.schema.required.includes("c"));
    return response(JSON.stringify({ ...challenge, body: "Pregunta #Inglés #inglés #Reto" }));
  });
  const doc = await db.get(collection("drafts", env), id);
  assert.equal(doc.design, "reel");
  assert.equal(doc.state, "draft");
  assert.equal(doc.summary, challenge.summary);
  assert.doesNotMatch(doc.body, /Example/);
  const tags = doc.body.match(/#[^\s]+/gu);
  assert.equal(tags.length, 5);
  assert.equal(new Set(tags.map((tag) => tag.toLowerCase())).size, 5);
  assert.ok(tags.includes("#A1Movers"));
});

test("an Instagram Reel needs approval and explicit confirmation before sharing a temporary video URL", async () => {
  const db = setup();
  const connected = {
    ...env,
    PASSLY_INSTAGRAM_USER_ID: "12345",
    PASSLY_INSTAGRAM_TOKEN: "fake",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
  };
  const { id } = await call({
    ...challenge,
    action: "draft",
    design: "reel",
    kind: "social",
    version: 0,
  });
  const request = { id, version: 1, confirmed: true };
  await assert.rejects(instagram(admin, request, connected, now), fail(409));
  await launch();
  await assert.rejects(instagram(admin, request, connected, now), fail(422));
  await call({ id, action: "approve", version: 1 });
  request.version = 2;
  await assert.rejects(
    instagram(admin, { ...request, confirmed: false }, connected, now),
    fail(422),
  );
  let ticket;
  let checks = 0;
  const mock = async (url, opts) => {
    if (opts.method === "GET")
      return Response.json({ status_code: ++checks < 3 ? "IN_PROGRESS" : "FINISHED" });
    const body = JSON.parse(opts.body);
    if (url.endsWith("/media")) {
      assert.equal(body.media_type, "REELS");
      assert.equal(body.caption, challenge.body);
      assert.equal(body.image_url, undefined);
      const link = new URL(body.video_url);
      assert.equal(link.pathname, "/api/marketing/reels/" + id);
      ticket = link.searchParams.get("ticket");
      assert.ok(shareable(await db.get(collection("drafts", env), id), ticket, now));
      return Response.json({ id: "123" });
    }
    assert.equal(checks, 3);
    assert.equal(body.creation_id, "123");
    return Response.json({ id: "456" });
  };
  await instagram(admin, request, connected, now, mock, async () => {});
  const posted = await db.get(collection("drafts", env), id);
  assert.equal(posted.state, "posted");
  assert.equal(shareable(posted, ticket, now), false);
});
