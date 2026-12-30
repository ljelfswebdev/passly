import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { randomBytes } from "node:crypto";
import { testStore } from "./adapter.js";
import { downloadContent, restoreContent } from "../src/lib/admin/backup.js";
import { saveSite, siteDocument } from "../src/lib/admin/site.js";
import { submitForm, formRevision } from "../src/lib/forms.js";
import { store } from "../src/lib/db.js";

const admin = { role: "admin", _id: "admin" };
beforeEach(() => {
  process.env.AUTH_SECRET = randomBytes(48).toString("hex");
  globalThis.__politestTestAdapter = testStore();
});

test("the sandbox account notice is validated and survives a site export and restore", async () => {
  const { account } = structuredClone((await siteDocument()).fields);
  account.register.testMailNotice = "<script>";
  await assert.rejects(saveSite(admin, { version: 1, changes: { account } }));
  account.register.testMailNotice = "Test account only";
  account.register.testAccessNotice = "Temporary access";
  await saveSite(admin, { version: 1, changes: { account } });
  const backup = await (await downloadContent(admin)).json();
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(backup);
  const { register } = (await siteDocument()).fields.account;
  assert.equal(register.testMailNotice, "Test account only");
  assert.equal(register.testAccessNotice, "Temporary access");
});

test("rights requests need no login or marketing permission, stay private and restore only the form", async () => {
  const site = await siteDocument();
  const { forms, account } = structuredClone(site.fields);
  account.register.termsLink = "Read the terms";
  const rights = {
    id: "derechos",
    active: true,
    name: "Rights",
    notice: "Test",
    button: "Send",
    successText: "Done",
    successTitle: "Saved",
    fields: [
      { type: "email", id: "email", label: "Email", required: true, options: [], placeholder: "" },
      {
        type: "textarea",
        id: "request",
        label: "Request",
        required: true,
        options: [],
        placeholder: "",
      },
    ],
  };
  if (!forms.items.some((item) => item.id === rights.id)) forms.items.push(rights);
  await assert.rejects(
    saveSite(admin, { version: 1, changes: { forms: { ...forms, contact: "derechos" } } }),
  );
  await saveSite(admin, { version: 1, changes: { forms, account } });
  const form = (await siteDocument()).fields.forms.items.find((item) => item.id === rights.id);
  const data = {
    id: crypto.randomUUID(),
    form: form.id,
    revision: formRevision(form),
    values: Object.fromEntries(
      form.fields.map((field) => [
        field.id,
        field.type === "email" ? "abc@example.test" : "erase me",
      ]),
    ),
  };
  await submitForm(data, async () => true);
  assert.equal((await store().get("submissions", data.id)).read, false);
  await assert.rejects(downloadContent({ role: "student" }), { status: 403 });
  const backup = await (await downloadContent(admin)).json();
  assert(!JSON.stringify(backup).includes("erase me"));
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(backup);
  assert.equal(
    (await siteDocument()).fields.account.register.termsLink,
    account.register.termsLink,
  );
  const restored = (await siteDocument()).fields.forms.items;
  assert.deepEqual(
    restored.filter((item) => item.id === rights.id),
    [form],
  );
});
