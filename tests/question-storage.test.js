import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { storeRevision } from "../src/lib/admin/revision-storage.js";
import { questionStorage, withQuestionStorage } from "../src/lib/learning/question-storage.js";
import { check, publicQuestion } from "../src/lib/learning/assessment.js";
import { freezeRound } from "../src/lib/learning/attempts.js";

const { BSON } = mongoose.mongo;
const roundTrip = (row) => BSON.deserialize(BSON.serialize(row, { ignoreUndefined: false }));

function bank() {
  return Array.from({ length: 10 }, (_, i) => ({
    id: "exercise-" + i,
    type: "single",
    prompt: "Sí · " + i + " · 🗺️",
    options: [
      { id: "left", text: "First" },
      { id: "right", text: "Second" },
    ],
    answer: i % 2 ? "left" : "right",
    feedback: { es: "Respuesta", en: "Explanation" },
  }));
}

function source(pack) {
  return {
    _id: createHash("sha256").update(JSON.stringify(pack)).digest("hex"),
    key: "paper",
    pack,
  };
}

test("question storage keeps learner order, marking, version and expiration through BSON", async () => {
  const storage = questionStorage({});
  const questions = freezeRound(bank());
  const row = {
    questions,
    v: 6,
    expireAt: new Date(),
    answers: { [questions[1].id]: questions[1].answer },
    grades: { [questions[0].id]: { comment: "Comentario" } },
    submitted: null,
  };
  const saved = roundTrip(await storage.encode(row));
  assert(saved.questions instanceof BSON.Binary);
  assert(BSON.calculateObjectSize(saved) < BSON.calculateObjectSize(row));
  const restored = await storage.decode(saved);
  assert.deepEqual(restored, row);
  assert(check(restored.questions[1], row.answers[questions[1].id]));
  assert.equal(publicQuestion(restored.questions[1]).answer, undefined);
  assert.deepEqual(await storage.decode(row), row);
  assert.equal(await storage.decode(null), null);
  const small = { questions: [{ id: "a" }] };
  assert.deepEqual(await storage.encode(small), small);
  await assert.rejects(storage.decode({ questions: Buffer.from("damaged") }));
});

test("only byte-identical images with the same question ID reuse their immutable revision", async () => {
  const image = randomBytes(24000).toString("base64");
  const questions = bank();
  questions[3].image = image;
  const original = source({ kind: "paper", questions });
  const pack = structuredClone(original.pack);
  pack.questions[3].image = "edited";
  const edited = source(pack);
  const db = {
    async get(name, hash) {
      assert.equal(name, "revisions");
      return hash === original._id ? original : edited;
    },
  };
  const row = { revision: original._id, questions: freezeRound(questions).reverse() };
  const saved = roundTrip(await questionStorage(db).encode(row));
  assert(BSON.calculateObjectSize(saved) < 2000);
  const read = questionStorage(db);
  assert.deepEqual(await read.decode(saved), row);
  await assert.rejects(read.decode({ ...saved, revision: edited._id }));
  await assert.rejects(questionStorage({ get: async () => null }).decode(saved));
  await assert.rejects(questionStorage({ get: async () => edited }).decode(saved));
  for (const variant of [
    { ...row, revision: edited._id },
    { ...row, revision: null },
    { ...row, questions: row.questions.map((q) => ({ ...q, id: q.id + "-changed" })) },
  ]) {
    const stored = roundTrip(await read.encode(variant));
    assert.deepEqual(await questionStorage({}).decode(stored), variant);
  }
});

test("a paper sharing audio can still be the image source for homework", async () => {
  const base = source({ kind: "paper", questions: [{ id: "x", audio: "recording" }] });
  const image = "sample".repeat(1000);
  const changed = source({
    ...base.pack,
    questions: [{ id: "x", audio: "recording", image }],
  });
  const shared = storeRevision(changed, base);
  const references = new Map([
    [changed._id, shared],
    [base._id, base],
  ]);
  const db = { get: async (_, id) => references.get(id) };
  const row = { revision: changed._id, questions: [{ id: "x", image }] };
  const saved = await questionStorage(db).encode(row);
  assert.deepEqual(await questionStorage(db).decode(roundTrip(saved)), row);
});

test("all work writes compact automatically and excluded questions stay out of projected reads", async () => {
  const raw = new Map();
  const store = withQuestionStorage({
    async save(name, doc, version) {
      const row = roundTrip({ ...doc, v: version + 1 });
      raw.set(name, row);
      return row;
    },
    async get(name) {
      return raw.get(name);
    },
    async list(name, filter, order, limit, projection) {
      const row = { ...raw.get(name) };
      if (projection?.questions === 0) delete row.questions;
      return [row];
    },
    async insertMissing(name, rows) {
      raw.set(name, roundTrip(rows[0]));
      return rows.length;
    },
  });
  for (const name of ["classWork", "attempts"]) {
    const doc = { _id: "one", questions: bank() };
    const first = await store.save(name, doc);
    assert.deepEqual(first.questions, doc.questions);
    assert(raw.get(name).questions instanceof BSON.Binary);
    const changed = await store.save(name, { ...first, answers: { one: "a" } }, first.v);
    assert.equal(changed.v, 2);
    assert.deepEqual(await store.get(name, doc._id), changed);
    assert.deepEqual(await store.list(name, {}), [changed]);
    const [projected] = await store.list(name, {}, "started", 0, { questions: 0 });
    assert.deepEqual(Object.keys(projected).sort(), ["_id", "answers", "v"]);
    await store.insertMissing(name, [doc]);
    assert(raw.get(name).questions instanceof BSON.Binary);
    assert.deepEqual(await store.get(name, doc._id), doc);
  }
  await store.save("revisions", { questions: bank() });
  assert.deepEqual(raw.get("revisions").questions, bank());
});
