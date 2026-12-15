import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { synthetic } from "./fixtures.js";
const sample = synthetic();
const articles = sample.posts.map((post) => ({ ...post, slug: post._id }));
const seedBlog = () => globalThis.__politestTestAdapter.insertMissing("posts", sample.posts);
import { findPost, publicPosts, savePost, blogIndex, getDraft } from "../src/lib/blog/posts.js";
import {
  filteredPosts,
  fromMadrid,
  madridInput,
  slugify,
  status,
  articleDate,
  minutes,
} from "../src/lib/blog/shared.js";
import { adminText, choicesIn } from "../src/lib/admin/messages.js";

const admin = { role: "admin", _id: "test-admin" },
  student = { role: "student" },
  editor = { role: "editor", _id: "test-editor" };
const now = Date.UTC(2026, 11, 14, 16);
const example = {
  ...articles[0],
  _id: "mi-articulo",
  version: 0,
  action: "draft",
  author: "Equipo Politest",
};
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore();
});

test("seeding is repeatable and preserves local edits and unpublishing", async () => {
  assert.equal(await seedBlog(), 9);
  const rows = await blogIndex(admin);
  assert.equal(rows.length, 9);
  const first = rows[0];
  assert.equal(first._id, articles[0].slug);
  await savePost(admin, { ...first, version: first.v, action: "draft", title: "Mi título" }, now);
  assert.equal(await seedBlog(), 0);
  assert.equal((await getDraft(editor, first._id)).title, "Mi título");
  assert.equal((await publicPosts(now)).length, 8);
  assert.equal(await findPost(first._id, now), null);
});

test("scheduled posts stay private until the exact Madrid minute, including on detail pages", async () => {
  const date = "2027-01-10T09:10",
    due = Date.UTC(2027, 0, 10, 8, 10);
  const planned = await savePost(admin, { ...example, date, action: "schedule" }, now);
  assert.equal(planned.releaseAt, due);
  assert.equal(madridInput(planned.releaseAt), date);
  assert.equal(status(planned, due - 1), "scheduled");
  assert.equal((await publicPosts(due - 1)).length, 0);
  assert.equal(await findPost(planned._id, due - 1), null);
  assert.equal(status(planned, due), "published");
  assert.equal((await publicPosts(due)).length, 1);
  assert.equal((await findPost(planned._id, due)).title, example.title);
  const changed = await savePost(
    admin,
    { ...example, version: planned.v, action: "save", title: "Nuevo título" },
    due + 42,
  );
  assert.equal(changed.releaseAt, due);
  const archived = await savePost(
    admin,
    { ...example, version: changed.v, action: "archive" },
    due + 50,
  );
  assert.equal(status(archived, due + 99), "archived");
  assert.equal(await findPost(planned._id, due + 99), null);
  const live = await savePost(
    admin,
    { ...example, version: archived.v, action: "publish" },
    due + 110,
  );
  assert.equal(live.releaseAt, due + 110);
  assert.ok(articleDate(due, "en", true).includes("09:10"));
});
test("Madrid clock changes, invalid and historical schedules are handled explicitly", async () => {
  assert.equal(fromMadrid("2027-07-06T10:40"), Date.UTC(2027, 6, 6, 8, 40));
  for (const date of [
    "",
    "2027-02-30T00:00",
    "2027-03-28T02:30",
    "2027-10-31T02:45",
    "2022-01-01T12:00",
  ]) {
    await assert.rejects(savePost(admin, { ...example, date, action: "schedule" }, now), {
      status: 422,
    });
  }
});
test("posts require editorial access, valid fields, unique slugs and current versions", async () => {
  for (const user of [null, student]) {
    await assert.rejects(blogIndex(user), { status: 403 });
    await assert.rejects(savePost(user, example), { status: 403 });
    await assert.rejects(getDraft(user, "mi-articulo"), { status: 403 });
  }
  await assert.rejects(savePost(editor, { ...example, action: "publish" }), { status: 403 });
  for (const changes of [
    { action: "save" },
    { _id: "new" },
    { _id: "../bad" },
    { category: "fake" },
    { title: "" },
    { action: "publish", body: "" },
    { action: "invalid" },
  ]) {
    await assert.rejects(savePost(admin, { ...example, ...changes }), { status: 422 });
  }
  const draft = await savePost(editor, example);
  assert.equal((await publicPosts(now)).length, 0);
  await assert.rejects(savePost(admin, example), { status: 409 });
  await assert.rejects(savePost(admin, { ...example, version: 8 }), { status: 409 });
  const live = await savePost(admin, { ...example, version: draft.v, action: "publish" }, now);
  await assert.rejects(savePost(editor, { ...example, version: live.v }), { status: 403 });
});
test("Spanish search, combined filters, sort order and paging work together", async () => {
  await seedBlog();
  const rows = await publicPosts(now);
  assert.equal(slugify("¿Qué día? Inglés A2"), "que-dia-ingles-a2");
  assert.equal(filteredPosts(rows, { tema: "examen", examen: "cambridge", q: "NUMEROS" }).total, 1);
  assert.equal(filteredPosts(rows, { q: "futbolxyz" }).total, 0);
  assert.equal(filteredPosts(rows, { orden: "antiguos" }).posts[0]._id, articles.at(-1).slug);
  assert.equal(filteredPosts(rows, { pagina: "10" }).posts.length, 3);
  assert.equal(filteredPosts(rows, {}).posts.length, 6);
  assert.equal(minutes(rows[0].body), 2);
});
test("admin labels translate without altering content or submitted keys", () => {
  const en = adminText("en"),
    es = adminText("es");
  assert.equal(en("Temario"), "Lessons");
  assert.equal(es("Temario"), "Temario");
  assert.equal(en(articles[0].title), articles[0].title);
  assert.equal(en("topic.slug · Propiedad no admitida."), "topic.slug · Unsupported property.");
  assert.deepEqual(choicesIn(en, { draft: "Borrador" }), { draft: "Draft" });
});
