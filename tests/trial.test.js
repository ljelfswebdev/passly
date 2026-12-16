import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { randomBytes } from "node:crypto";
import { testStore } from "./adapter.js";
import {
  editTrial,
  trialSettings,
  issueTrialSession,
  permittedTrial,
  trialView,
} from "../src/lib/trial.js";
import { downloadContent, restoreContent } from "../src/lib/admin/backup.js";
import { saveSite, siteDocument } from "../src/lib/admin/site.js";
import { submitForm, formRevision } from "../src/lib/forms.js";
import { store } from "../src/lib/db.js";

const admin = { role: "admin", _id: "admin" };
beforeEach(() => {
  process.env.AUTH_SECRET = randomBytes(48).toString("hex");
  globalThis.__politestTestAdapter = testStore();
});

test("trial sessions expire, cannot be modified, and are revoked immediately", async () => {
  const action = { operation: "issue", version: 0 };
  await assert.rejects(editTrial({ role: "student" }, action), { status: 403 });
  const { code, invitations } = await editTrial(admin, action);
  const entry = await trialSettings();
  assert.equal(JSON.stringify(entry).includes(code), false);
  assert.equal(JSON.stringify(trialView(entry)).includes("hash"), false);
  assert.throws(() => issueTrialSession(entry, { code }));
  assert.throws(() => issueTrialSession(entry, { code: "bad", adult: "yes" }));
  const token = issueTrialSession(entry, { code, adult: "yes" });
  assert(permittedTrial(entry, token));
  assert(!permittedTrial(entry, token.toUpperCase()));
  assert(!permittedTrial(entry, token, Date.now() + 8 * 3600000));
  await assert.rejects(editTrial(admin, action), { status: 409 });
  await editTrial(admin, { operation: "revoke", id: invitations[0].id, version: 1 });
  assert(!permittedTrial(await trialSettings(), token));
  await assert.rejects(editTrial(admin, { operation: "open", version: 2 }), { status: 422 });
  await editTrial(admin, { operation: "open", confirmed: true, version: 2 });
  assert(permittedTrial(await trialSettings()));
});

test("rights requests need no login or marketing permission, stay private and restore only the form", async () => {
  const site = await siteDocument();
  const { forms, account } = structuredClone(site.fields);
  for (const key of [
    "trialTitle",
    "trialIntro",
    "trialAdult",
    "trialCode",
    "trialSubmit",
    "termsLink",
  ])
    account.register[key] = "Example " + key;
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
  forms.items.push(rights);
  await assert.rejects(
    saveSite(admin, { version: 1, changes: { forms: { ...forms, contact: "derechos" } } }),
  );
  await saveSite(admin, { version: 1, changes: { forms, account } });
  const form = (await siteDocument()).fields.forms.items.at(-1);
  const data = {
    id: crypto.randomUUID(),
    form: form.id,
    revision: formRevision(form),
    values: { email: "abc@example.test", request: "erase me" },
  };
  await editTrial(admin, { operation: "issue", version: 0 });
  await submitForm(data, async () => true);
  assert.equal((await store().get("submissions", data.id)).read, false);
  await assert.rejects(downloadContent({ role: "student" }), { status: 403 });
  const backup = await (await downloadContent(admin)).json();
  assert(!JSON.stringify(backup).includes("erase me"));
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(backup);
  assert.equal(
    (await siteDocument()).fields.account.register.trialCode,
    account.register.trialCode,
  );
  assert.equal((await siteDocument()).fields.forms.items.at(-1).id, "derechos");
});
