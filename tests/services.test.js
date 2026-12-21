import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  accountMailReady,
  deliver,
  deliverContact,
  mailProvider,
  mailReady,
  supportAvailable,
} from "../src/lib/mail.js";
import {
  cloudReady,
  getCover,
  uploadCover,
  siteFolder,
  prepareImage,
} from "../src/lib/admin/media.js";
import { saveSite, siteDocument } from "../src/lib/admin/site.js";
import { catalogue, revision, preview } from "../src/lib/admin/catalogue.js";
import { publicQuestion } from "../src/lib/learning/assessment.js";
import { testData } from "./fixtures.js";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";

const email = {
  RESEND_API_KEY: "fake-key",
  RESEND_FROM_EMAIL: "Politest <sender@example.test>",
  CONTACT_RECIPIENT_EMAIL: "help@example.test",
};
const cloud = {
  CLOUDINARY_API_KEY: "fake-id",
  CLOUDINARY_API_SECRET: "fake-secret",
  CLOUDINARY_CLOUD_NAME: "test",
  CLOUDINARY_UPLOAD_PRESET: "test-preset",
  CLOUDINARY_FOLDER: "cambridge",
};
const sample = { to: "student@example.test", subject: "Verificación", text: "Mensaje de prueba" };
test("Resend test sender enables owner notifications only", () => {
  const sandbox = { ...email, RESEND_FROM_EMAIL: "Passly <onboarding@resend.dev>" };
  assert.equal(supportAvailable(sandbox), true);
  assert.equal(mailReady(sandbox), false);
  assert.equal(mailReady({ ...email, RESEND_FROM_EMAIL: "onboarding@resend.dev" }), false);
  assert.equal(mailReady(email), true);
  const placeholder = { ...email, RESEND_FROM_EMAIL: "Passly <sender@your-domain.es>" };
  assert.equal(mailReady(placeholder), false);
  assert.equal(mailProvider(placeholder), null);
});
test("sandbox account mail requires one explicit recipient and never opens general delivery", () => {
  const sandbox = {
    ...email,
    RESEND_FROM_EMAIL: "onboarding@resend.dev",
    RESEND_TEST_RECIPIENT: " Owner@example.test ",
  };
  const owner = "owner@example.test";
  assert.equal(accountMailReady(owner, sandbox), true);
  assert.equal(accountMailReady(sample.to, sandbox), false);
  assert.equal(accountMailReady(email.CONTACT_RECIPIENT_EMAIL, sandbox), false);
  assert.equal(mailReady(sandbox), false);
  for (const patch of [
    { RESEND_API_KEY: "" },
    { RESEND_TEST_RECIPIENT: "" },
    { RESEND_TEST_RECIPIENT: owner + "," + sample.to },
    { RESEND_FROM_EMAIL: "unknown@resend.dev" },
    { POLITEST_DISABLE_EXTERNAL: "1" },
    { POLITEST_DEMO: "1" },
  ]) {
    assert.equal(accountMailReady(owner, { ...sandbox, ...patch }), false);
  }
  assert.equal(accountMailReady(sample.to, { ...sandbox, ...email }), true);
});

test("Resend request uses the configured sender with a private key, SMTP still available", async () => {
  assert.equal(mailProvider(email), "Resend");
  assert.equal(
    mailProvider({ SMTP_URL: "smtp://example.test", SMTP_FROM: "user@example.test" }),
    "SMTP",
  );
  assert.equal(supportAvailable(email), true);
  assert.equal(supportAvailable({ ...email, CONTACT_RECIPIENT_EMAIL: "" }), false);
  let captured;
  const send = async (url, options) => {
    captured = { url, headers: options.headers, body: JSON.parse(options.body) };
    return Response.json({ id: "sent" });
  };
  assert.ok(await deliver({ ...sample, replyTo: "support@example.test" }, email, send));
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.equal(captured.headers.Authorization, "Bearer fake-key");
  assert.deepEqual(captured.body, {
    from: email.RESEND_FROM_EMAIL,
    to: [sample.to],
    reply_to: "support@example.test",
    subject: "Passly · Verificación",
    text: sample.text,
  });
  await assert.rejects(deliver({ ...sample, to: "test\nBcc: extra@example.test" }, email, send), {
    status: 400,
  });
  await assert.rejects(
    deliver(sample, email, async () => Response.json({ message: "secret" }, { status: 403 })),
    { status: 502 },
  );
});
test("local contact opt-in only sends to the configured sandbox inbox on loopback", async () => {
  const env = {
    ...email,
    ...cloud,
    RESEND_FROM_EMAIL: "Passly <onboarding@resend.dev>",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    FORM_NOTIFICATION_EMAIL: sample.to,
    POLITEST_DISABLE_EXTERNAL: "1",
    PASSLY_LOCAL_CONTACT: "1",
  };
  const blocked = () => assert.fail("Unexpected external request");
  assert.equal(await deliver(sample, env, blocked), false);
  assert.equal(cloudReady(env), false);
  assert.equal(
    await deliverContact({ ...sample, to: email.CONTACT_RECIPIENT_EMAIL }, env, blocked),
    false,
  );
  for (const patch of [
    { POLITEST_DEMO: "1" },
    { PASSLY_LOCAL_CONTACT: "0" },
    { NEXT_PUBLIC_SITE_URL: "https://example.test" },
    { VERCEL_ENV: "preview" },
    { RESEND_FROM_EMAIL: email.RESEND_FROM_EMAIL },
    { RESEND_API_KEY: "", SMTP_URL: "smtp://example.test", SMTP_FROM: sample.to },
  ]) {
    assert.equal(await deliverContact(sample, { ...env, ...patch }, blocked), false);
  }
  let recipient;
  assert.equal(
    await deliverContact(sample, env, async (url, options) => {
      recipient = JSON.parse(options.body).to;
      return Response.json({ id: "sent" });
    }),
    true,
  );
  assert.deepEqual(recipient, [sample.to]);
});

test("demo and isolated QA never transmit mail or media", async () => {
  for (const key of ["POLITEST_DISABLE_EXTERNAL", "POLITEST_DEMO"]) {
    const cfg = { ...email, ...cloud, [key]: "1" };
    assert.equal(mailProvider(cfg), null);
    assert.equal(cloudReady(cfg), false);
    assert.equal(await deliver(sample, cfg, () => assert.fail()), false);
    await assert.rejects(
      uploadCover("abc", "admin", cfg, () => assert.fail()),
      { status: 503 },
    );
  }
});
test("cover validation rejects unsafe files, folders and invented media references", async () => {
  globalThis.__politestTestAdapter = testStore();
  assert.throws(() => siteFolder({ ...cloud, CLOUDINARY_FOLDER: "../unrelated" }));
  await assert.rejects(prepareImage(Buffer.from("<svg/>").toString("base64")), { status: 400 });
  await assert.rejects(prepareImage("a".repeat(4194305)), { status: 400 });
  await assert.rejects(getCover("https://invalid.test/image.webp"), { status: 400 });
});
test("an admin can save a processed Cloudinary cover and restore the local original", async () => {
  globalThis.__politestTestAdapter = testStore();
  const admin = { role: "admin", _id: "admin" };
  const data = readFileSync("public/cambridge.webp", "base64");
  const uploaded = await uploadCover(data, admin._id, cloud, async (bytes, opts) => {
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    assert.equal(opts.folder, "cambridge/portada");
    assert.equal(opts.overwrite, false);
    assert.equal(opts.upload_preset, "test-preset");
    return { version: 123, public_id: opts.folder + "/" + opts.public_id, format: "webp" };
  });
  assert.ok(
    uploaded.url.startsWith("https://res.cloudinary.com/test/image/upload/v123/cambridge/portada/"),
  );
  const { fields, v } = await siteDocument();
  const change = { version: v, changes: { guest: { ...fields.guest, cover: uploaded } } };
  await assert.rejects(saveSite({ role: "student" }, change), { status: 403 });
  await saveSite(admin, change);
  assert.deepEqual((await siteDocument()).fields.guest.cover, uploaded);
  assert.deepEqual((await siteDocument()).fields.member, fields.member);
  await saveSite(admin, { version: v + 1, changes: { guest: { ...fields.guest, cover: null } } });
  assert.equal((await siteDocument()).fields.guest.cover, null);
});
test("question image changes require a registered upload and meaningful alt text", async () => {
  globalThis.__politestTestAdapter = testStore();
  const admin = { role: "admin", _id: "admin" };
  const doc = await catalogue();
  const paper = await revision(doc.items["cambridge-lectura-01"].live.hash);
  const q = paper.questions[0];
  const uploaded = await uploadCover(
    readFileSync("public/cambridge.webp", "base64"),
    admin._id,
    cloud,
    async (_bytes, opts) => ({
      public_id: opts.folder + "/" + opts.public_id,
      version: 1,
      format: "webp",
    }),
  );
  const validate = () => preview(admin, JSON.stringify(paper), "update");
  Object.assign(q, { imageId: uploaded.id, image: uploaded.url, imageAlt: "" });
  await assert.rejects(validate, { status: 422 });
  q.imageAlt = "Test image";
  assert.equal((await validate()).changes[0].state, "actualizado");
  assert.equal(publicQuestion(q).imageAlt, q.imageAlt);
  assert.equal(publicQuestion(q).imageId, undefined);
  q.image = uploaded.url.replace("/v1/", "/v2/");
  await assert.rejects(validate, { status: 422 });
});
test("published content is read from storage, including all current revisions", async () => {
  globalThis.__politestTestAdapter = testStore();

  assert.equal((await store().list("revisions")).length, testData().revisions.length);
  const doc = await catalogue();
  assert.equal(Object.keys(doc.items).length, testData().revisions.length);
  const hash = doc.items.g25.live.hash;
  const item = await store().get("revisions", hash);
  const before = store().get;
  let read = false;
  store().get = async (name, id) => {
    if (name === "revisions" && id === hash) read = true;
    return before(name, id);
  };
  assert.deepEqual(await revision(hash), item.pack);
  assert.ok(read);
});
