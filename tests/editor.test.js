import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { preview, catalogue, revision, editorial, published } from "../src/lib/admin/catalogue.js";
import { testData } from "./fixtures.js";
import { parsePack, validateBatch } from "../src/lib/admin/validation.js";
import { start, owned, submit } from "../src/lib/learning/attempts.js";
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore();
});
const editor = { _id: "editor", role: "editor" },
  reviewer = { _id: "reviewer", role: "reviewer" };
async function example() {
  return revision((await catalogue()).items.g25.draft.hash);
}
test("strict import schema, nested duplicate keys, answers, membership and translations", async () => {
  assert.throws(() => parsePack('{"key":1,"k\\u0065y":2}'));
  assert.throws(() => parsePack('{"__proto__":{}}'));
  assert.throws(() => parsePack("[".repeat(30) + "]".repeat(30)));
  for (const mutate of [
    (p) => (p.questions[1].answer = "xyz"),
    (p) => (p.topic.title.en = ""),
    (p) => (p.sets[0].questionIds[0] = "g25-q33"),
    (p) => (p.questions[1].feedback.es = "<script>"),
    (p) => (p.questions[1].note = "extra"),
    (p) => (p.topic.routes = ["unlisted"]),
    (p) => (p.schemaVersion = 2),
  ]) {
    const p = await example();
    mutate(p);
    assert.throws(() =>
      validateBatch(
        p,
        testData()
          .revisions.map((r) => r.pack)
          .filter((p) => p.kind === "route"),
      ),
    );
  }
});
test("import twice, protect conflicting previews and undo atomically", async () => {
  const p = await example();
  p.topic.title.es = "Cambio reversible";
  const raw = JSON.stringify(p);
  const dry = await preview(editor, raw, "update");
  assert.equal((await preview(editor, raw)).changes[0].state, "conflicto");
  const { id } = await preview(editor, raw, "update", dry.token);
  assert.equal((await preview(editor, raw)).changes[0].state, "sin cambios");
  await assert.rejects(preview(editor, raw, "update", dry.token), { status: 409 });
  await assert.rejects(preview({ _id: "a", role: "student" }, raw), { status: 403 });
  const doc = await catalogue();
  assert.notEqual(doc.items.g25.live.title.es, p.topic.title.es);
  await editorial(editor, { action: "undo", version: doc.v, id });
  assert.notEqual((await example()).topic.title.es, p.topic.title.es);
});
test("frozen submissions survive editing and bilingual approval", async () => {
  const owner = "guest:x";
  const a = await start({ mode: "lesson", topic: "g25", stage: "easy" }, owner);
  const initial = await submit(a.id, owner);
  const p = await example();
  p.questions[0].feedback.es = "Nueva explicación";
  const raw = JSON.stringify(p);
  const dry = await preview(editor, raw, "update");
  await preview(editor, raw, "update", dry.token);
  await editorial(editor, { action: "review", id: "g25", version: 1 });
  const publish = { action: "publish", id: "g25", version: 2, confirmed: true };
  await assert.rejects(editorial(editor, publish), { status: 403 });
  await editorial(reviewer, publish);
  const copy = await start({ mode: "lesson", topic: "g25", stage: "easy" }, owner);
  assert.equal((await owned(copy.id, owner)).questions[0].feedback.es, "Nueva explicación");
  assert.deepEqual(await owned(a.id, owner), initial);
});
test("a new topic can be published without redeploying", async () => {
  const before = (await published(await catalogue())).lessons.length;
  const p = await example();
  const raw = JSON.stringify(p)
    .replaceAll("g25", "g99")
    .replace('"present-perfect"', '"prueba-editorial"');
  const dry = await preview(editor, raw);
  await preview(editor, raw, "create", dry.token);
  assert.equal((await published(await catalogue())).lessons.length, before);
  await editorial(editor, { action: "review", id: "g99", version: 1 });
  await editorial(reviewer, { action: "publish", id: "g99", version: 2, confirmed: true });

  assert.ok(
    (await published(await catalogue())).lessons.some((t) => t.slug === "prueba-editorial"),
  );
});

test("immutable snapshots share concurrent reads, isolate edits and retry after failure", async () => {
  const db = globalThis.__politestTestAdapter;
  const hash = (await catalogue()).items.g25.draft.hash;
  const get = db.get.bind(db);
  let reads = 0;
  db.get = async (name, key) => {
    if (name === "revisions" && ++reads === 1) throw Error("Temporary failure");
    return get(name, key);
  };
  await assert.rejects(revision(hash), /Temporary failure/);
  const [first, second] = await Promise.all([revision(hash), revision(hash)]);
  first.topic.title.es = "Edit";
  assert.notEqual(second.topic.title.es, first.topic.title.es);
  assert.deepEqual(await revision(hash), second);
  assert.equal(reads, 2);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await assert.rejects(revision(hash), { status: 404 });
});
