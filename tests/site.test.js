import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { testData } from "./fixtures.js";
import { testStore } from "./adapter.js";
import { siteDocument, siteFields, saveSite } from "../src/lib/admin/site.js";
import { restoreContent, exportContent, validateBackup } from "../src/lib/admin/backup.js";
import { catalogue, revision } from "../src/lib/admin/catalogue.js";
import { start } from "../src/lib/learning/attempts.js";
const admin = { role: "admin", _id: "test-admin" };
const visitor = { role: "student", _id: "test-student" };
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore({ posts: true });
});

test("independent audience content, shared page settings and conflicting writes", async () => {
  const { fields, v } = await siteDocument();
  const guest = { ...fields.guest, heading: "Guest update", primaryLink: "/gramatica" };
  const changes = { guest, faq: [["Test?", "Response"]] };
  await assert.rejects(saveSite(visitor, { version: v, changes }), { status: 403 });
  const next = await saveSite(admin, { version: v, changes });
  assert.equal(next.version, v + 1);
  assert.deepEqual((await siteFields()).guest, guest);
  assert.deepEqual((await siteFields()).member, fields.member);
  await assert.rejects(saveSite(admin, { version: v, changes }), { status: 409 });
  const member = { ...fields.member, heading: "Signed in {nombre}", intro: "{siguiente}" };
  await saveSite(admin, { version: next.version, changes: { member } });
  assert.deepEqual((await siteFields()).member, member);
  assert.deepEqual((await siteFields()).guest, guest);
  assert.deepEqual((await siteFields()).faq, changes.faq);
});

test("invalid form data never replaces the published copy", async () => {
  const { fields, v } = await siteDocument();
  const published = await siteFields();
  for (const change of [
    { heading: "" },
    { eyebrow: "<b>text</b>" },
    { primaryLink: "//example.test" },
    { primaryLink: "javascript:void(0)" },
    { cover: { id: "bad" } },
    { position: "broken" },
    { extra: "0" },
  ]) {
    await assert.rejects(
      saveSite(admin, { version: v, changes: { guest: { ...fields.guest, ...change } } }),
    );
  }
  await assert.rejects(saveSite(admin, { version: v, changes: { oops: "test" } }));
  assert.deepEqual((await siteDocument()).fields, fields);
  assert.deepEqual(await siteFields(), published);
});

test("all editable sections round trip, answer keys stay private and old attempts keep the old questions", async () => {
  const { fields, diagnostic, v } = await siteDocument();
  const input = { mode: "diagnostic", route: diagnostic[0].route };
  const a = await start(input, "guest:before");
  const next = structuredClone(diagnostic);
  next[0].prompt = "Test version 2";
  await saveSite(admin, { version: v, changes: { ...fields, diagnostic: next } });
  const b = await start(input, "guest:after");
  assert.equal(b.questions[0].prompt, next[0].prompt);
  assert.notEqual(a.questions[0].prompt, b.questions[0].prompt);
  assert.ok(!Object.hasOwn(await siteFields(), "diagnostic"));
  assert.equal(b.questions[0].answer, undefined);
});
test("editorial backups restore once and empty stores never serve starter lessons", async () => {
  await assert.rejects(exportContent(visitor), { status: 403 });
  const backup = await exportContent(admin);
  assert.equal(backup.revisions.length, testData().revisions.length);
  assert.equal(backup.posts.length, testData().posts.length);
  assert.equal(backup.users, undefined);
  if (backup.fields.pricing.comingSoon) {
    const invalid = { ...backup, fields: structuredClone(backup.fields) };
    invalid.fields.pricing.comingSoon = "<invalid>";
    assert.throws(() => validateBackup(invalid));
    assert.equal(backup.settings, undefined);
  }
  if (backup.fields.listings.mocks.skillLabel) {
    const invalid = { ...backup, fields: structuredClone(backup.fields) };
    invalid.fields.listings.mocks.skillReading = "";
    assert.throws(() => validateBackup(invalid));
  }
  const incomplete = { ...backup, fields: { ...backup.fields } };
  delete incomplete.fields.forms;
  assert.throws(() => validateBackup(incomplete));
  const [first, ...remaining] = backup.revisions;
  const invalidRevision = { ...first, pack: { ...first.pack, schemaVersion: 3 } };
  const bad = { ...backup, revisions: [invalidRevision, ...remaining] };
  assert.throws(() => validateBackup(bad));
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await assert.rejects(catalogue(), { status: 503 });
  await assert.rejects(siteDocument(), { status: 503 });
  await assert.rejects(revision("absent"), { status: 404 });
  assert.equal(await restoreContent(backup), testData().revisions.length);
  await assert.rejects(restoreContent(backup), { status: 409 });
  const doc = await catalogue();
  assert.equal(Object.keys(doc.items).length, testData().revisions.length);
  assert.equal((await revision(doc.items.g25.live.hash)).topic.id, "g25");
  const restored = await siteDocument();
  assert.deepEqual(restored.fields, backup.fields);
  assert.deepEqual(restored.challenges, backup.challenges);
  assert.deepEqual(restored.adventures, backup.adventures);
  // Public views expose challenge labels without the private question bank.
  const visible = backup.challenges
    ? { ...backup.fields, challenges: backup.challenges.labels }
    : backup.fields;
  assert.deepEqual(await siteFields(), visible);
});

test("billing period labels validate together and survive editorial export and restore", async () => {
  const { fields, v } = await siteDocument();
  const pricing = {
    ...fields.pricing,
    termLabel: "Test period",
    monthlyTerm: "Test month",
    quarterlyTerm: "Test quarter",
    annualTerm: "Test year",
    bestValue: "Test value badge",
    savingsLabel: "Saving {amount} ({percent})",
    equivalentLabel: "{amount} monthly",
    savingsBasis: "Test comparison",
  };
  const changes = { pricing };
  await saveSite(admin, { version: v, changes });
  const backup = await exportContent(admin);
  assert.deepEqual(backup.fields.pricing, pricing);
  for (const patch of [
    { bestValue: "" },
    { bestValue: "X".repeat(33) },
    { savingsLabel: "Save {amount}" },
    { equivalentLabel: "No amount" },
    { savingsBasis: "<invalid>" },
  ]) {
    const fields = { ...backup.fields, pricing: { ...pricing, ...patch } };
    assert.throws(() => validateBackup({ ...backup, fields }));
  }
  const invalid = { ...pricing, annualTerm: "" };
  assert.throws(() =>
    validateBackup({ ...backup, fields: { ...backup.fields, pricing: invalid } }),
  );
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(backup);
  assert.deepEqual((await siteFields()).pricing, pricing);
});
