import { test } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { siteDocument, saveSite } from "../src/lib/admin/site.js";
import { validateTeacherEnglish } from "../src/lib/admin/structure.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";
import { teacherEnglishLabels } from "../src/lib/classroom/teacher-labels.js";
import { teacherSettings, activityTitle } from "../src/lib/classroom/language.js";
import { csvReport } from "../src/lib/classroom/work.js";

const english = {
  ...Object.fromEntries(Object.keys(teacherEnglishLabels).map((k) => [k, "EN " + k])),
  titles: "Uno=One\nDos=Two",
  messages: "Uno=One",
};
test("teacher language settings are scoped to the teacher and do not translate class names", () => {
  const base = {
    classroom: { dashboard: "Sample", mixed: "M", series: "S" },
    studio: { sheet: "Plain" },
    teacherEnglish: english,
  };
  assert.equal(teacherSettings(base, { preference: "en" }), base);
  const view = teacherSettings(base, { teacherLanguage: "en", preference: "es" });
  assert.equal(view.classroom.dashboard, english.dashboard);
  assert.equal(view.studio.sheet, english.studio_sheet);
  assert.equal(view.classroom.formatNames.translation, english.format_translation);
  assert.equal(activityTitle("Uno · Dos 03", view.classroom), "One · Two 03");
  assert.equal(base.classroom.dashboard, "Sample");
  assert.equal(base.studio.sheet, "Plain");
  const csv = csvReport(
    { name: "Uno", students: [{ id: "student", name: "Dos" }] },
    [{ title: "Uno", tasks: [{ title: "Dos" }] }],
    [],
    view.classroom,
  );
  assert.ok(csv.includes('"Uno";"Dos";"Uno";"Two"'));
});
test("teacher dashboard translations validate and survive export and restore", async () => {
  for (const patch of [
    { dashboard: "" },
    { accountBack: "<script>" },
    { messages: "x=y\nx=z" },
    { titles: "wrong" },
    { sheet: "", studio_sheet: "<script>" },
  ]) {
    assert.throws(() => validateTeacherEnglish({ ...english, ...patch }), { status: 422 });
  }
  globalThis.__politestTestAdapter = testStore({ posts: true });
  const { v } = await siteDocument();
  const actor = { role: "admin", _id: "fixture-editor" };
  await saveSite(actor, { version: v, changes: { teacherEnglish: english } });
  const content = await exportContent(actor);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(content);
  assert.deepEqual((await siteDocument()).fields.teacherEnglish, english);
});
