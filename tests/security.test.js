import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { saveSite, siteDocument } from "../src/lib/admin/site.js";
import { authenticate, canUseAccount, createUser, testRegistrationOpen } from "../src/lib/auth.js";
import { hashPassword, matchesPassword, compromised } from "../src/lib/passwords.js";
import {
  liveSession,
  devices,
  revokeDevice,
  refreshStaff,
  requireRecent,
  staffIdle,
  recentWindow,
  securityEvent,
} from "../src/lib/session-security.js";
import { securityAlert } from "../src/lib/security-alerts.js";
import { launchSecurity } from "../src/lib/security-config.js";
import { endpoint } from "../src/lib/api.js";
import { readLimitedJson, readLimitedText } from "../src/lib/request-security.js";
import { contentSecurityPolicy } from "../src/lib/content-security.js";
import {
  createRoom,
  joinRoom,
  leaveGuest,
  manageRoom,
  member,
  roomByCode,
  studentToken,
} from "../src/lib/classroom/rooms.js";
import { validateClassroom } from "../src/lib/admin/structure.js";
import { securityLabels } from "../src/lib/classroom/labels.js";

const secret = () => randomBytes(32).toString("hex");

beforeEach((t) => {
  globalThis.__politestTestAdapter = testStore({ empty: true });
  const original = process.env;
  process.env = {
    ...original,
    AUTH_SECRET: secret(),
    POLITEST_DISABLE_EXTERNAL: "1",
    NODE_ENV: "test",
  };
  delete process.env.VERCEL_ENV;
  t.after(() => {
    process.env = original;
    delete globalThis.__cmsRateLimitAdapter;
  });
});

test("long Unicode passwords preserve the suffix and legacy bcrypt remains readable", async () => {
  const pass = "Una frase diferente con acentos áéíóú ".repeat(3);
  const record = await hashPassword(pass);
  assert.ok(await matchesPassword(pass, record));
  assert.ok(!(await matchesPassword(pass + "!", record)));
  assert.ok(!(await matchesPassword(pass, undefined)));
  const legacy = secret();
  assert.ok(await matchesPassword(legacy, await bcrypt.hash(legacy, 4)));
  await assert.rejects(hashPassword("x".repeat(20)));
  await assert.rejects(hashPassword(secret().repeat(3)));
});

test("breach screening sends just the prefix and ignores zero-count padding", async () => {
  const pass = secret();
  const digest = createHash("sha1").update(pass).digest("hex").toUpperCase();
  for (const count of [0, 4]) {
    const result = await compromised(pass, async (url, options) => {
      assert.equal(url, "https://api.pwnedpasswords.com/range/" + digest.slice(0, 5));
      assert.equal(options.headers["Add-Padding"], "true");
      assert.equal(options.redirect, "error");
      return new Response(digest.slice(5) + ":" + count + "\r\n");
    });
    assert.equal(result, count > 0);
  }
  await assert.rejects(compromised(pass, async () => new Response("invalid")));
});

function productionMail(t) {
  Object.assign(process.env, {
    VERCEL_ENV: "production",
    POLITEST_DISABLE_EXTERNAL: "0",
    NEXT_PUBLIC_SITE_URL: "https://portal.example.test",
    RESEND_API_KEY: "fixture",
    RESEND_FROM_EMAIL: "team@example.test",
    PASSLY_SECURITY_EMAIL: "security@example.test",
  });
  const inbox = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("https://api.pwnedpasswords.com/"))
      return new Response("A".repeat(35) + ":0");
    assert.equal(url, "https://api.resend.com/emails");
    inbox.push(JSON.parse(options.body));
    return Response.json({ id: "test" });
  });
  return inbox;
}

test("registration rejects missing or mismatched confirmation before creating an account or sending mail", async (t) => {
  const inbox = productionMail(t);
  const password = secret();
  for (const next of ["/mi-cuenta", "/profesores", "/clase/12345678"]) {
    for (const confirmPassword of [undefined, "", password + " "]) {
      await assert.rejects(
        authenticate("register", {
          name: "Test",
          email: "signup@example.test",
          terms: "yes",
          eligible: "yes",
          password,
          confirmPassword,
          next,
        }),
        { status: 400, message: "Las contraseñas nuevas no coinciden." },
      );
    }
  }
  assert.equal(inbox.length, 0);
  assert.equal((await store().list("users")).length, 0);
  assert.equal((await store().list("sessions")).length, 0);
});

test("production registration is neutral, requires verification and preserves the return page", async (t) => {
  globalThis.__politestTestAdapter = testStore();
  const inbox = productionMail(t);
  const input = {
    email: "new@example.test",
    name: "Test",
    eligible: "yes",
    terms: "yes",
    password: secret(),
    next: "/profesores",
  };
  input.confirmPassword = input.password;
  const first = await authenticate("register", input);
  assert.equal(first.next, undefined);
  assert.deepEqual(await authenticate("register", input), first);
  assert.equal(inbox.length, 1);
  const token = inbox[0].text.split("?token=")[1];
  assert.equal((await store().list("sessions")).length, 0);
  const result = await authenticate("verify", { token });
  assert.equal(result.next, "/login?next=%2Fprofesores");
  await assert.rejects(authenticate("verify", { token }));
  assert.ok((await store().list("users"))[0].verifiedAt);
});

test("sandbox registration verifies just the owner and keeps reset mail private", async (t) => {
  globalThis.__politestTestAdapter = testStore();
  const inbox = productionMail(t);
  const { account } = structuredClone((await siteDocument()).fields);
  account.register.testMailNotice = "Test inbox only";
  await saveSite({ role: "admin", _id: "test" }, { version: 1, changes: { account } });
  const owner = "owner@example.test";
  process.env.RESEND_FROM_EMAIL = "Passly <onboarding@resend.dev>";
  process.env.RESEND_TEST_RECIPIENT = owner;
  const input = {
    name: "Test",
    email: " Owner@EXAMPLE.test ",
    eligible: "yes",
    terms: "yes",
    password: secret(),
  };
  input.confirmPassword = input.password;
  const other = { email: "other@example.test" };
  await assert.rejects(authenticate("register", { ...input, ...other }), {
    status: 403,
    message: account.register.testMailNotice,
  });
  assert.equal((await store().list("users")).length, 0);
  assert.equal(inbox.length, 0);
  const response = await authenticate("register", input);
  assert.equal(response.next, undefined);
  assert.equal(inbox.length, 1);
  assert.equal((await store().list("users"))[0].verifiedAt, null);
  await assert.rejects(authenticate("login", input), { status: 403 });
  assert.equal((await store().list("sessions")).length, 0);
  assert.equal(inbox.length, 2);
  const token = inbox[1].text.split("?token=")[1];
  await authenticate("verify", { token });
  await assert.rejects(authenticate("verify", { token }));
  assert.ok((await store().list("users"))[0].verifiedAt);
  await store().save("users", { ...other, _id: "other", active: true, version: 1 });
  const neutral = await authenticate("forgot", other);
  assert.deepEqual(await authenticate("forgot", input), neutral);
  assert.equal(inbox.length, 3);
  assert.match(inbox[2].text, /restablecer/);
  for (const message of inbox) assert.deepEqual(message.to, [owner]);
});

test("immediate test access only applies to new learner accounts on the configured Vercel site", async (t) => {
  const inbox = productionMail(t);
  const origin = "https://test-portal.vercel.app";
  Object.assign(process.env, {
    NEXT_PUBLIC_SITE_URL: origin,
    PASSLY_TEST_REGISTRATION_ORIGIN: origin,
    RESEND_FROM_EMAIL: "Passly <onboarding@resend.dev>",
    RESEND_TEST_RECIPIENT: "owner@example.test",
  });
  assert.equal(testRegistrationOpen(), true);
  const input = { name: "Test", email: "learner@example.test", password: secret() };
  const user = await createUser(input);
  assert.equal(user.verifiedAt, null);
  assert.equal(canUseAccount(user), true);
  assert.equal(canUseAccount({ ...user, testRegistration: undefined }), false);
  assert.equal(canUseAccount({ ...user, role: "admin" }), false);
  for (const patch of [
    { PASSLY_TEST_REGISTRATION_ORIGIN: "" },
    { NEXT_PUBLIC_SITE_URL: "https://other.vercel.app" },
    {
      NEXT_PUBLIC_SITE_URL: "https://example.test",
      PASSLY_TEST_REGISTRATION_ORIGIN: "https://example.test",
    },
    { RESEND_FROM_EMAIL: "team@example.test" },
    { RESEND_API_KEY: "" },
    { POLITEST_DISABLE_EXTERNAL: "1" },
  ]) {
    const env = { ...process.env, ...patch };
    assert.equal(testRegistrationOpen(env), false);
    assert.equal(canUseAccount(user, env), false);
  }
  assert.equal(inbox.length, 0);
  process.env.RESEND_FROM_EMAIL = "team@example.test";
  await assert.rejects(authenticate("login", input), { status: 403 });
  assert.match(inbox[0].text, /restablecer/);
  const token = inbox[0].text.split("?token=")[1];
  await authenticate("reset", { token, password: secret() });
  const converted = await store().get("users", user._id);
  assert.equal(converted.testRegistration, undefined);
  assert.ok(converted.verifiedAt);
  assert.equal(converted.version, user.version + 1);
  assert.equal(canUseAccount(converted), true);
});

test("staff idle deadline, fresh password requirement, owner-scoped session revocation", async () => {
  const now = Date.now();
  const user = { _id: randomUUID(), role: "admin", active: true, version: 2 };
  const row = await store().save("sessions", {
    _id: secret(),
    device: randomUUID(),
    owner: user._id,
    created: now - 120000,
    lastActive: now - 120000,
    expireAt: new Date(now + 3600000),
    version: 2,
  });
  assert.ok(liveSession(row, user));
  assert.ok(!liveSession({ ...row, lastActive: now - staffIdle }, user, now));
  assert.ok(!liveSession(row, { ...user, version: 3 }));
  assert.ok(!liveSession(row, { ...user, active: false }));
  assert.throws(() => requireRecent(user, now - recentWindow), { status: 428 });
  requireRecent(user, now);
  await refreshStaff({ ...row, user });
  assert.ok((await store().get("sessions", row._id)).lastActive >= now);
  await revokeDevice({ ...user, _id: "other" }, row.device);
  const list = await devices(user, row.device);
  assert.equal(list[0].current, true);
  assert.ok(!JSON.stringify(list).includes(row._id));
  await revokeDevice(user, row.device);
  assert.deepEqual(await devices(user, row.device), []);
});

test("class locks protect enrolment, and guest sessions expire and can be revoked independently", async () => {
  const teacher = await store().save("users", {
    _id: "teacher",
    active: true,
    role: "student",
    tierOverride: "teacher",
  });
  const room = await createRoom(teacher, "Test");
  const one = await joinRoom(room.code, "Ana");
  const two = await joinRoom(room.code, "Leo");
  const act = (action, student) => manageRoom(teacher, { room: room._id, action, student });
  const read = () => roomByCode(room.code);
  const token = studentToken(two.room, one.student.id);
  const other = studentToken(two.room, two.student.id);
  assert.ok(!member(two.room, studentToken(two.room, one.student.id, Date.now() - 1)));
  await act("lock");
  await assert.rejects(joinRoom(room.code, "Rae"), { status: 404 });
  assert.equal((await joinRoom(room.code, "Ana", one.pin)).student.id, one.student.id);
  await act("unlock");
  await act("revoke", one.student.id);
  assert.ok(!member(await read(), token));
  assert.ok(member(await read(), other));
  await act("revoke-all");
  assert.ok(!member(await read(), other));
  const fresh = await joinRoom(room.code, "Leo", two.pin);
  const renewed = studentToken(fresh.room, two.student.id);
  assert.ok(member(await read(), renewed));
  await leaveGuest(fresh.room, fresh.student);
  assert.ok(!member(await read(), renewed));
  assert.equal((await read()).students.length, 2);
});

test("classroom security controls validate while old editorial snapshots remain valid", async () => {
  const site = await testStore().get("site", "main");
  const copy = structuredClone(site.fields.classroom);
  if (!copy) return;
  assert.throws(() => validateClassroom({ ...copy, endGuest: "<script>" }));
  for (const key of Object.keys(securityLabels)) delete copy[key];
  assert.deepEqual(validateClassroom(copy), copy);
});

test("security events retain only internal references and bound notification volume", async (t) => {
  const inbox = productionMail(t);
  let count = 0;
  globalThis.__cmsRateLimitAdapter = { consume: async () => ({ allowed: ++count === 1 }) };
  const actor = { _id: randomUUID(), password: secret(), email: "hidden@example.test" };
  await securityEvent("admin.role", actor, 200, randomUUID());
  await securityAlert("admin.role");
  const [entry] = await store().list("securityEvents");
  assert.ok(entry.expireAt > Date.now());
  assert.equal(entry.actor, actor._id);
  assert.equal(inbox.length, 1);
  assert.deepEqual(inbox[0].to, ["security@example.test"]);
  assert.ok(!JSON.stringify([entry, inbox]).includes(actor.email));
  assert.ok(!JSON.stringify([entry, inbox]).includes(actor.password));
});

test("auth request limits are shared per normalized account and redact identifiers", async () => {
  const keys = [];
  globalThis.__cmsRateLimitAdapter = {
    consume: async ({ key }) => {
      keys.push(key);
      return { allowed: keys.length < 6, retryAfter: 15 };
    },
  };
  const route = endpoint(() => ({ ok: true }), { anonymous: true, group: "auth" });
  const make = (email, ip) =>
    route(
      new Request("https://example.test/api/auth/login", {
        method: "POST",
        headers: {
          host: "example.test",
          origin: "https://example.test",
          "content-type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({ email }),
      }),
      { params: { action: "login" } },
    );
  assert.equal((await make("Demo@example.test", "192.0.2.1")).status, 200);
  const blocked = await make(" demo@EXAMPLE.TEST ", "192.0.2.2");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "15");
  assert.equal(keys[2], keys[5]);
  assert.notEqual(keys[0], keys[3]);
  assert.ok(keys.every((key) => /^[a-f0-9]{64}$/.test(key)));
});

test("production CSP, request size and JSON schema boundaries", async () => {
  const policy = contentSecurityPolicy("example");
  const script = policy.split(";").find((line) => line.includes("script-src "));
  assert.match(script, /'nonce-example'/);
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval/);
  const request = (body) =>
    new Request("https://example.test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
  await assert.rejects(readLimitedText(request("12345"), 4), { status: 413 });
  await assert.rejects(readLimitedJson(request('{"field":{"$invalid":1}}')), { status: 400 });
});

test("launch checks reject weak or public secrets and insecure database configuration", () => {
  const config = {
    AUTH_SECRET: secret(),
    CRON_SECRET: secret(),
    PASSLY_SECURITY_EMAIL: "team@example.test",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
    MONGODB_URI: "mongodb+srv://db.example.test",
  };
  assert.deepEqual(launchSecurity(config), []);
  const issues = launchSecurity({
    ...config,
    CRON_SECRET: config.AUTH_SECRET,
    NEXT_PUBLIC_TOKEN: "fixture",
    MONGODB_URI: config.MONGODB_URI + "/?tls=false",
  });
  assert.equal(issues.length, 3);
});

test("alerts without a dedicated inbox go only to the first active verified administrator", async (t) => {
  const inbox = productionMail(t);
  delete process.env.PASSLY_SECURITY_EMAIL;
  globalThis.__cmsRateLimitAdapter = { consume: async () => ({ allowed: true }) };
  for (const [index, role] of ["student", "admin", "admin", "admin"].entries()) {
    await store().save("users", {
      _id: randomUUID(),
      role,
      created: index,
      active: true,
      verifiedAt: index === 1 ? null : Date.now(),
      email: "user" + index + "@example.test",
    });
  }
  await securityAlert("admin.payments");
  assert.deepEqual(inbox[0].to, ["user2@example.test"]);
});
