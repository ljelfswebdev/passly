import test from "node:test";
import assert from "node:assert/strict";
import {
  readLimitedJson,
  clientAddress,
  opaqueKey,
  errorResponse,
  assertTrustedMutation,
  RequestError,
} from "../src/lib/request-security.js";
import {
  validEmail,
  createUser,
  hashPassword,
  constantMatch,
  authenticate,
  sign,
} from "../src/lib/auth.js";
import { store, update } from "../src/lib/db.js";
import { testStore } from "./adapter.js";
import { dayKey, reviewQueue, comparable } from "../src/lib/learning/progress.js";
import { randomBytes } from "node:crypto";
function request(body, headers = {}) {
  return new Request("https://example.test/api", {
    method: "POST",
    headers: {
      host: "example.test",
      origin: "https://example.test",
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}
test("bounded UTF-8 JSON and same-origin requests", async () => {
  const r = request('{"nombre":"Ángela"}', { "x-forwarded-for": "127.0.0.1, 127.0.0.2" });
  assertTrustedMutation(r);
  assert.equal(clientAddress(r), "127.0.0.1");
  assert.equal((await readLimitedJson(r)).nombre, "Ángela");
  await assert.rejects(readLimitedJson(request("[]")), { status: 400 });
  await assert.rejects(readLimitedJson(request('{"x":2}'), 4), { status: 413 });
  await assert.rejects(readLimitedJson(request("bad")), { status: 400 });
  await assert.rejects(readLimitedJson(request("{}", { "content-length": "1000" }), 10), {
    status: 413,
  });
  await assert.rejects(readLimitedJson(request("{}", { "content-type": "text/html" })), {
    status: 415,
  });
  assert.throws(() => assertTrustedMutation(request("{}", { "sec-fetch-site": "cross-site" })), {
    status: 403,
  });
  assert.throws(
    () => assertTrustedMutation(request("{}", { origin: "https://not-example.test" })),
    { status: 403 },
  );
  assert.throws(() => assertTrustedMutation(request("{}", { origin: "bad" })), { status: 403 });
  assert.notEqual(opaqueKey("a", "b"), opaqueKey("ab"));
  assert.equal(errorResponse(new RequestError("error")).status, 400);
  assert.equal(errorResponse(new Error()).status, 500);
});
test("account normalisation, one-use verification and revocation after reset", async () => {
  globalThis.__politestTestAdapter = testStore();
  process.env.AUTH_SECRET = randomBytes(32).toString("hex");
  assert.equal(validEmail(" PI@example.test  "), "pi@example.test");
  assert.throws(() => validEmail("bad"));
  await assert.rejects(hashPassword("short"));
  const password = randomBytes(16).toString("hex");
  const u = await createUser({ name: "Ana", email: "ana@example.test", password });
  assert.notEqual(u.password, password);
  await assert.rejects(authenticate("login", { email: u.email, password: "wrong" }), {
    status: 401,
  });
  assert.ok(constantMatch(password, password));
  assert.ok(!constantMatch(password, password + "1"));
  const token = randomBytes(32).toString("hex");
  await update("users", u._id, (doc) => ({
    ...doc,
    verify: { key: sign(token), expires: Date.now() + 30000 },
    reset: { key: sign(token), expires: Date.now() + 30000 },
  }));
  await authenticate("verify", { token });
  await assert.rejects(authenticate("verify", { token }));
  await authenticate("reset", { password: randomBytes(15).toString("hex"), token });
  await assert.rejects(authenticate("reset", { password, token }));
  const changed = await store().get("users", u._id);
  assert.equal(changed.version, 2);
  assert.ok(changed.verifiedAt);
  await authenticate(
    "profile",
    {
      name: "Ana",
      route: "unknown",
      preference: "en",
      zone: "Atlantic/Canary",
      goal: 3,
      examDate: "2027-05-23",
    },
    changed,
  );
  assert.equal((await store().get("users", u._id)).preference, "en");
  await authenticate("bookmark", { id: "g25" }, changed);
  assert.deepEqual((await store().get("users", u._id)).bookmarks, ["g25"]);
});
test("practice reviews use 1, 3 and 7 days and keep assessed components separate", () => {
  const start = Date.parse("2026-12-01T11:00Z");
  const row = (day, correct, stage = "easy") => ({
    submitted: start + day * 86400000,
    stage,
    score: { total: 5 },
    results: [{ key: "g25/time", correct }],
  });
  const h = [row(0, false), row(0.1, true)];
  assert.equal(dayKey(reviewQueue(h)[0].due), "2026-12-02");
  h.push(row(2, true));
  assert.equal(dayKey(reviewQueue(h)[0].due), "2026-12-06");
  h.push(row(6, true));
  assert.equal(dayKey(reviewQueue(h)[0].due), "2026-12-14");
  h.push(row(14, true));
  assert.equal(reviewQueue(h).length, 0);
  h.push(row(15, false, "hard"));
  assert.equal(comparable(h).length, 5);
});

test("forgot password sends a single-use 30 minute link with a neutral public response", async (t) => {
  globalThis.__politestTestAdapter = testStore({ empty: true });
  const env = {
    AUTH_SECRET: randomBytes(32).toString("hex"),
    NEXT_PUBLIC_SITE_URL: "https://politest.example.test",
    RESEND_API_KEY: "qa-only",
    RESEND_FROM_EMAIL: "support@example.test",
    POLITEST_DISABLE_EXTERNAL: "0",
    POLITEST_DEMO: "0",
    ADMIN_PATH: "admin",
  };
  const config = Object.keys(env).map((k) => [k, process.env[k]]);
  t.after(() => {
    for (const [k, v] of config)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  Object.assign(process.env, env);
  const inbox = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    inbox.push(JSON.parse(options.body));
    return Response.json({ id: "test-message" });
  });
  const password = randomBytes(16).toString("hex");
  const u = await createUser({ name: "QA", email: "user@politest.invalid", password });
  const requestLink = () => authenticate("forgot", { email: u.email });
  const unknown = await authenticate("forgot", { email: "missing@politest.invalid" });
  assert.equal(inbox.length, 0);
  const start = Date.now();
  assert.deepEqual(await requestLink(), unknown);
  assert.deepEqual(inbox[0].to, [u.email]);
  const readToken = () => {
    const link = new URL(inbox.at(-1).text.split("\n").at(-1));
    assert.equal(link.origin, env.NEXT_PUBLIC_SITE_URL);
    assert.equal(link.pathname, "/restablecer");
    const token = link.searchParams.get("token");
    assert.ok(token && token.length === 64);
    return token;
  };
  const earlier = readToken();
  const { reset } = await store().get("users", u._id);
  assert.equal(reset.key, sign(earlier));
  assert.ok(reset.expires >= start + 1800000 && reset.expires <= Date.now() + 1800000);
  await requestLink();
  const token = readToken();
  assert.notEqual(earlier, token);
  await assert.rejects(authenticate("reset", { token: earlier, password }), { status: 400 });
  await assert.rejects(authenticate("reset", { token, password, confirmPassword: "different" }), {
    status: 400,
  });
  const newPassword = randomBytes(16).toString("hex");
  const body = { token, password: newPassword, confirmPassword: newPassword };
  assert.equal((await authenticate("reset", body)).next, "/login?restablecida=1");
  await assert.rejects(authenticate("reset", body), { status: 400 });
  const changed = await store().get("users", u._id);
  assert.equal(changed.version, 2);
  assert.equal(changed.reset, undefined);
  await authenticate("forgot", { email: u.email });
  const expired = readToken();
  await update("users", u._id, (user) => ({
    ...user,
    reset: { ...user.reset, expires: Date.now() - 1 },
  }));
  await assert.rejects(authenticate("reset", { token: expired, password }), { status: 400 });
  const admin = await createUser(
    { name: "Staff", email: "staff@politest.invalid", password },
    true,
  );
  await authenticate("forgot", { email: admin.email });
  assert.equal(
    (await authenticate("reset", { ...body, token: readToken() })).next,
    "/admin/login?restablecida=1",
  );
  const logs = t.mock.method(console, "warn", () => {});
  globalThis.fetch.mock.mockImplementation(async () => Response.json({}, { status: 503 }));
  assert.deepEqual(await requestLink(), unknown);
  assert.deepEqual(logs.mock.calls[0].arguments, ["Passly · password_reset_delivery_failed"]);
  process.env.POLITEST_DISABLE_EXTERNAL = "1";
  await assert.rejects(requestLink(), { status: 503 });
});

test("registration requires eligibility and terms even without the form", async () => {
  for (const input of [{}, { terms: "yes" }, { eligible: "yes" }]) {
    await assert.rejects(authenticate("register", input), { status: 422 });
  }
});
