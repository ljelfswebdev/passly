import test from "node:test";
import assert from "node:assert/strict";
import { breadcrumbs, listingMeta, snippet } from "../src/lib/search.js";
import { searchCopy } from "../src/lib/admin/structure.js";
import { testStore } from "./adapter.js";
import { siteDocument, saveSite } from "../src/lib/admin/site.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";
test("canonical pages keep their page number and omit private query terms", () => {
  const copy = { title: "Testing", intro: "An example" };
  assert.equal(
    listingMeta("/blog", copy, { pagina: "2" }, 3).alternates.canonical,
    "/blog?pagina=2",
  );
  const filtered = listingMeta("/blog", copy, { q: "sensitive", pagina: "2" }, 3);
  assert.equal(filtered.robots.index, false);
  assert(!JSON.stringify(filtered).includes("sensitive"));
  assert.equal(breadcrumbs(["Test", "/blog"]).itemListElement.length, 2);
  assert(snippet("Test", "Example ".repeat(80)).length <= 164);
});
test("search copy validates and survives editorial export and restore", async () => {
  globalThis.__politestTestAdapter = testStore();
  const admin = { _id: "admin", role: "admin" };
  const general = (await siteDocument()).fields.general;
  const search = { lessonLabel: "Lesson", exerciseLabel: "Practice", relatedGuides: "Guides" };
  for (const key of ["a2", "b1", "b2", "c1"]) search[key] = { title: key, description: "Sample" };
  assert.throws(() => searchCopy({ ...search, c1: { title: "", description: "missing" } }));
  await saveSite(admin, { version: 1, changes: { general: { ...general, search } } });
  const data = await exportContent(admin);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  assert.deepEqual((await siteDocument()).fields.general.search, search);
});
