import { test } from "node:test";
import assert from "node:assert/strict";
import { readVersioned } from "../src/lib/admin/versioned.js";

test("editorial snapshots coalesce, isolate readers and recheck updates and removal", async () => {
  let doc = { v: 1, items: { test: true } };
  let reads = 0;
  const db = {
    async version() {
      return doc?.v;
    },
    async get() {
      reads++;
      return structuredClone(doc);
    },
  };
  const read = () => readVersioned(db, "catalogues");
  const [a, b] = await Promise.all([read(), read()]);
  a.items.test = false;
  assert.equal(b.items.test, true);
  assert.deepEqual(await read(), doc);
  assert.equal(reads, 1);
  doc = { v: 2, items: {} };
  assert.deepEqual(await read(), doc);
  assert.equal(reads, 2);
  assert.deepEqual(await readVersioned({ ...db }, "catalogues"), doc);
  assert.equal(reads, 3);
  doc = null;
  assert.equal(await read(), null);
  await assert.rejects(readVersioned(db, "sessions"));
});

test("a failed snapshot read does not poison the next request", async () => {
  const db = {
    version: async () => 1,
    get: async () => {
      throw new Error("offline");
    },
  };
  await assert.rejects(readVersioned(db, "site"), /offline/);
  db.get = async () => ({ v: 1 });
  assert.deepEqual(await readVersioned(db, "site"), { v: 1 });
  db.version = async () => {
    throw new Error("offline");
  };
  await assert.rejects(readVersioned(db, "site"), /offline/);
});
