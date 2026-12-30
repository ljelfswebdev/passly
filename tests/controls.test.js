import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { setStudentTier } from "../src/lib/admin/students.js";
import {
  hasPlus,
  hasPaidPlus,
  hasBillingActivity,
  permitted,
  tierOverride,
} from "../src/lib/billing/access.js";
import { checkout } from "../src/lib/billing/stripe.js";
import { siteFields, siteDocument, saveSite, formEditorData } from "../src/lib/admin/site.js";
import { validateMenus, validateForms, publicMenus } from "../src/lib/admin/structure.js";
import { exportContent } from "../src/lib/admin/backup.js";
import { formRevision, submitForm, manageSubmission, validateAnswers } from "../src/lib/forms.js";
import {
  choosePreferences,
  savePreference,
  readPreference,
  preferenceChoice,
} from "../src/lib/preferences.js";
const admin = { _id: "team", role: "admin" };
const free = {
  _id: "student",
  email: "test@example.test",
  role: "student",
  active: true,
  version: 5,
};
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore({ posts: true });
  process.env.STRIPE_PRICE_ID = "test-price";
  process.env.STRIPE_PRODUCT_ID = "test-product";
  process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
});
test("only an admin can set a student override and it does not confer staff or paid status", async () => {
  const student = await store().save("users", free);
  const grant = { id: student._id, tier: "plus", version: 1 };
  for (const role of ["student", "support", "billing", "editor", "reviewer", undefined])
    await assert.rejects(setStudentTier({ role }, grant), { status: 403 });
  for (const bad of [{ tier: "admin" }, { tier: null }, { id: {} }, { version: 0 }])
    await assert.rejects(setStudentTier(admin, { ...grant, ...bad }), { status: 422 });
  await store().save("users", { ...admin, active: true, email: "team@example.test" });
  await assert.rejects(setStudentTier(admin, { ...grant, id: "team" }), { status: 404 });
  const result = await setStudentTier(admin, grant);
  const u = await store().get("users", student._id);
  assert.ok(hasPlus(u) && permitted({ access: "plus", kind: "paper" }, u));
  assert.equal(u.version, 5);
  assert.equal(u.role, "student");
  assert.equal(u.tierChange.actor, admin._id);
  assert.equal(hasBillingActivity(u), false);
  assert.equal(hasPaidPlus(u), false);
  await assert.rejects(setStudentTier(admin, { ...grant, tier: "auto" }), { status: 409 });
  await assert.rejects(checkout({ ...u, verifiedAt: 1 }, {}), { status: 409 });
  await setStudentTier(admin, { ...grant, version: result.version, tier: "auto" });
  assert.equal(hasPlus(await store().get("users", student._id)), false);
});
test("forcing Free requires explicit confirmation for paid access and restoring Automatic follows Stripe", async () => {
  const billing = {
    price: "test-price",
    product: "test-product",
    live: false,
    verified: true,
    paidThrough: Date.now() + 60000,
    status: "active",
    subscription: "sub",
  };
  await store().save("users", { ...free, billing });
  const input = { id: "student", tier: "free", version: 1 };
  await assert.rejects(setStudentTier(admin, input), { status: 409 });
  await setStudentTier(admin, { ...input, confirmBilling: true });
  const limited = await store().get("users", "student");
  assert.ok(hasPaidPlus(limited) && hasBillingActivity(limited) && !hasPlus(limited));
  assert.deepEqual(limited.billing, billing);
  assert.equal(permitted({ kind: "paper", access: "plus" }, limited), false);
  assert.ok(permitted({ kind: "lesson", access: "free" }, limited));
  await setStudentTier(admin, { id: "student", tier: "auto", version: limited.v });
  const restored = await store().get("users", "student");
  assert.equal(tierOverride(restored), "auto");
  assert.ok(hasPlus(restored));
  assert.equal(hasPlus(restored, billing.paidThrough), false);
});
test("reordered menu items and custom locations persist while unsafe targets are refused", async () => {
  const { fields, v } = await siteDocument();
  const menus = structuredClone(fields.menus);
  const links = [
    { label: "Second", link: "/contacto" },
    { label: "First", link: "https://example.test/" },
  ];
  menus.items.push({ name: "New", id: "new", links });
  menus.locations.mobile = "new";
  await saveSite(admin, { changes: { menus }, version: v });
  assert.deepEqual(publicMenus(fields.general, (await siteFields()).menus).mobile, links);
  for (const bad of ["javascript:alert(1)", "//example.test", "data:image/gif", "/a b"]) {
    menus.items.at(-1).links[0].link = bad;
    assert.throws(() => validateMenus(menus), { status: 422 });
  }
});
test("all form controls validate against the published schema, including mandatory explicit consent", () => {
  const fields = ["text", "email", "textarea", "checkbox", "radio", "select", "consent"].map(
    (type) => ({ id: type, label: type, type, required: true, options: ["A", "B"] }),
  );
  const form = {
    id: "test",
    active: true,
    name: "Form",
    successTitle: "Done",
    successText: "OK",
    notice: "Terms",
    button: "Submit",
    fields,
  };
  const fixture = { contact: form.id, items: [form] };
  const valid = validateForms(fixture).items[0];
  const values = {
    text: "QA",
    email: "qa@example.test",
    textarea: "Example",
    checkbox: true,
    radio: "A",
    select: "B",
    consent: true,
  };
  assert.equal(validateAnswers(valid, values).length, 7);
  for (const invalid of [
    { email: "bad" },
    { radio: "C" },
    { checkbox: "yes" },
    { select: "Z" },
    { textarea: " " },
    { consent: false },
    { recipient: "forged@example.test" },
  ]) {
    assert.throws(() => validateAnswers(valid, { ...values, ...invalid }), { status: 422 });
  }
  fields.pop();
  assert.throws(() => validateForms(fixture), { status: 422 });
});
test("form recipients stay private, submissions survive provider failures and retries use the configured mailbox", async () => {
  const site = await siteDocument();
  const forms = structuredClone(formEditorData(site));
  const recipient = "private@example.test";
  for (const form of forms.items) form.recipient = "default@example.test";
  const original = forms.items.find((form) => form.id === forms.contact);
  original.recipient = recipient;
  await assert.rejects(
    saveSite(admin, {
      version: 1,
      changes: { forms: { ...forms, items: [{ ...original, recipient: "bad" }] } },
    }),
    { status: 422 },
  );
  await saveSite(admin, { version: 1, changes: { forms } });
  const form = (await siteFields()).forms.items.find((item) => item.id === forms.contact);
  assert.ok(!JSON.stringify(form).includes(recipient));
  assert.equal(
    formEditorData(await siteDocument()).items.find((item) => item.id === forms.contact).recipient,
    recipient,
  );
  const values = Object.fromEntries(
    form.fields.map((f) => [
      f.id,
      f.type === "email" ? "user@example.test" : f.type === "consent" ? true : "private question",
    ]),
  );
  const payload = {
    id: randomUUID(),
    revision: formRevision(form),
    form: form.id,
    values,
    recipient: "wrong@example.test",
  };
  await assert.rejects(submitForm({ ...payload, revision: "old" }), { status: 409 });
  await assert.rejects(submitForm({ ...payload, website: "bot" }));
  let calls = 0;
  const fail = async () => {
    calls++;
    throw Error("no mail");
  };
  assert.deepEqual(await submitForm(payload, fail), { ok: true });
  assert.deepEqual(await submitForm(payload, fail), { ok: true });
  assert.equal(calls, 1);
  const [row] = await store().list("submissions");
  assert.equal(row.delivery, "failed");
  assert.equal(row.answers.at(-1).value, true);
  const retry = { id: row._id, version: row.v, action: "retry" };
  const newAddress = "updated@example.test";
  original.recipient = newAddress;
  await saveSite(admin, { version: 2, changes: { forms } });
  assert.equal(
    formRevision((await siteFields()).forms.items.find((item) => item.id === forms.contact)),
    payload.revision,
  );
  await assert.rejects(manageSubmission(free, retry), { status: 403 });
  let notification;
  await manageSubmission(admin, retry, async (opts) => {
    notification = opts;
    return true;
  });
  assert.equal(notification.to, newAddress);
  assert.ok(notification.text.includes("/envios/" + payload.id));
  assert.ok(!notification.text.includes("private question"));
  assert.equal((await store().get("submissions", row._id)).delivery, "sent");
  const backup = JSON.stringify(await exportContent(admin));
  assert.ok(
    !backup.includes(recipient) &&
      !backup.includes(newAddress) &&
      !backup.includes("private question"),
  );
});
test("each form keeps its own inbox and delivery preserves concurrent read changes", async () => {
  const site = await siteDocument();
  const forms = structuredClone(formEditorData(site));
  const first = forms.items.find((form) => form.id === forms.contact);
  for (const form of forms.items) form.recipient = form.id + "@example.test";
  first.recipient = "first@example.test";
  forms.items.push({ ...first, id: "second", name: "Second", recipient: "second@example.test" });
  await saveSite(admin, { version: site.v, changes: { forms } });
  const saved = await siteDocument();
  assert.deepEqual(
    formEditorData(saved).items.map((f) => f.recipient),
    forms.items.map((form) => form.recipient),
  );
  for (const [index, form] of saved.fields.forms.items.entries()) {
    const id = randomUUID();
    const values = Object.fromEntries(
      form.fields.map((f) => [
        f.id,
        f.type === "consent" ? true : f.type === "email" ? "person@example.test" : "Test",
      ]),
    );
    let to;
    await submitForm(
      { form: form.id, id, revision: formRevision(form), values },
      async (message) => {
        to = message.to;
        await manageSubmission(admin, { id, action: "read", version: 1 });
        return true;
      },
    );
    assert.equal(to, forms.items[index].recipient);
    const row = await store().get("submissions", id);
    assert.equal(row.read, true);
    assert.equal(row.delivery, "sent");
  }
});
test("device preferences require opt-in and can be withdrawn", () => {
  const data = new Map();
  globalThis.document = { cookie: "", documentElement: { dataset: { theme: "dark" } } };
  globalThis.location = { protocol: "https:" };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => data.get(k),
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    },
  });
  try {
    savePreference("theme", "light");
    assert.equal(data.size, 0);
    choosePreferences(true);
    savePreference("lang", "es");
    assert.equal(preferenceChoice(), "allow");
    assert.equal(readPreference("theme"), "dark");
    assert.equal(readPreference("lang"), "es");
    choosePreferences(false);
    assert.equal(data.size, 0);
    assert.equal(readPreference("theme"), null);
  } finally {
    delete globalThis.document;
    delete globalThis.location;
    delete globalThis.localStorage;
  }
});

test("editable submenus resolve after export and reject nested or missing menus", async () => {
  const { fields, v } = await siteDocument();
  const menus = structuredClone(fields.menus);
  const parent = menus.items.find((m) => m.id === menus.locations.header);
  const children = [{ label: "A2 Demo", link: "/gramatica?ruta=demo" }];
  menus.items.push({ name: "Sample levels", id: "test-levels", links: children });
  parent.links[0].submenu = "test-levels";
  menus.backLabel = "Test return";
  menus.allLabel = "Test overview";
  assert.throws(() => validateMenus({ ...menus, backLabel: "" }), { status: 422 });
  assert.throws(() => validateMenus({ ...menus, allLabel: "<html>" }), { status: 422 });
  await saveSite(admin, { changes: { menus }, version: v });
  const backup = await exportContent(admin);
  const restored = validateMenus(backup.fields.menus);
  assert.equal(restored.backLabel, menus.backLabel);
  assert.equal(restored.allLabel, menus.allLabel);
  assert.deepEqual(publicMenus(fields.general, restored).header[0].children, children);
  children[0].submenu = parent.id;
  assert.throws(() => validateMenus(menus), { status: 422 });
  delete children[0].submenu;
  parent.links[0].submenu = "absent-menu";
  assert.throws(() => validateMenus(menus), { status: 422 });
});
