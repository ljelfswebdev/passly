import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readRevision, storeRevision, prepareRevision } from "../src/lib/admin/revision-storage.js";

function revision(pack, key = "test") {
  return {
    _id: createHash("sha256").update(JSON.stringify(pack)).digest("hex"),
    key,
    pack,
  };
}

test("large exercise banks return byte-for-byte original JSON after storage", async () => {
  const row = revision({
    kind: "lesson",
    questions: Array.from({ length: 240 }, (_, i) => ({ id: i, prompt: "¿Dino? 🦕" })),
  });
  const stored = storeRevision(row);
  assert.ok(stored.gzip);
  assert.deepEqual(await readRevision(stored), row.pack);
  await assert.rejects(readRevision({ ...stored, _id: "wrong" }));
});

test("only identical recordings in one self-contained revision can be shared", async () => {
  const source = revision({ kind: "paper", questions: [{ audio: "a" }, { audio: "b" }] });
  const row = revision({
    kind: "paper",
    questions: [{ audio: "b", prompt: "Test" }, { audio: "c" }, { audio: "a" }],
  });
  const archived = storeRevision(row, source);
  assert.equal(archived.audioSource, source._id);
  const db = {
    get: async (name, id) => (name === "revisions" && id === source._id ? source : null),
  };
  assert.deepEqual(await readRevision(archived, db), row.pack);
  assert.deepEqual(storeRevision(row, { ...source, key: "other" }), row);
  assert.deepEqual(storeRevision(source, archived), source);
  await assert.rejects(readRevision(archived, { get: async () => null }));
  await assert.rejects(readRevision(archived, { get: async () => row }));
});

test("private tracks keep questions and answers local and preserve old audio references", async () => {
  const source = revision({
    kind: "paper",
    questions: [{ audio: "clip", prompt: "hidden", answer: "private" }, { audioFrom: "first" }],
    programme: { cues: ["cue"], order: [0] },
  });
  let bytes;
  const stored = await prepareRevision(source, undefined, async (data) => {
    bytes = data;
    return { sha: "test", version: 1 };
  });
  const { gunzipSync, gzipSync } = await import("node:zlib");
  assert.deepEqual(JSON.parse(gunzipSync(bytes)), ["clip", "cue"]);
  assert.ok(!stored.pack);
  const load = async () => bytes;
  assert.deepEqual(await readRevision(stored, null, load), source.pack);
  const old = revision({ kind: "paper", questions: [{ audio: "clip" }] });
  const db = { get: async () => stored };
  assert.deepEqual(await readRevision(storeRevision(old, source), db, load), old.pack);
  await assert.rejects(readRevision(stored, db, async () => gzipSync('["wrong","cue"]')));
  await assert.rejects(
    prepareRevision(source, undefined, async () => {
      throw new Error("offline");
    }),
  );
});
