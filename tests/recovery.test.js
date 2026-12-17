import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import mongoose from "mongoose";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";
import { start, owned, submit, saveAnswer } from "../src/lib/learning/attempts.js";
import { prepareRevision, readRevision } from "../src/lib/admin/revision-storage.js";
import { createHash } from "node:crypto";

// Exercise both recovery paths without copying a real account or exporting a live catalogue.
test(
  "a recovered account can resume a frozen attempt and still owns its original results",
  { skip: Boolean(process.env.POLITEST_TEST_SNAPSHOT) },
  async () => {
    globalThis.__politestTestAdapter = testStore({ posts: true });
    const user = await store().save("users", {
      _id: "synthetic-owner",
      route: "unknown",
      studyMinutes: 15,
    });
    const completed = await start({ mode: "diagnostic" }, user._id, user);
    await submit(completed.id, user._id, user);
    const draft = await start(
      { mode: "review", attempt: completed.id, question: completed.questions[0].id },
      user._id,
      user,
    );
    const option = draft.questions[0].options[0].id;
    const saved = await saveAnswer(draft.id, user._id, user, {
      v: draft.v,
      index: 0,
      value: option,
    });
    const content = await exportContent({ _id: "synthetic-editor", role: "admin" });
    assert.doesNotMatch(JSON.stringify(content), /synthetic-owner/);
    const { BSON } = mongoose.mongo;
    const account = gzipSync(
      BSON.serialize({
        users: await store().list("users"),
        attempts: await store().list("attempts"),
      }),
    );

    globalThis.__politestTestAdapter = testStore({ empty: true });
    await restoreContent(content);
    const restored = BSON.deserialize(gunzipSync(account));
    for (const name of ["users", "attempts"]) await store().insertMissing(name, restored[name]);
    const learner = await store().get("users", user._id);
    assert.equal(learner.studyMinutes, 15);
    assert.ok((await owned(completed.id, learner._id, learner)).submitted);
    const next = await owned(draft.id, learner._id, learner);
    assert.equal(next.v, saved.v);
    assert.equal(next.answers[draft.questions[0].id], option);
    await assert.rejects(owned(draft.id, "guest:other"), { status: 404 });
    assert.equal((await submit(draft.id, learner._id, learner, next.v)).score.blank, 2);
  },
);

test("private recording recovery verifies the expected immutable revision", async () => {
  const pack = {
    kind: "paper",
    questions: [{ id: "unit", audio: Buffer.from("fixture-only").toString("base64") }],
  };
  const _id = createHash("sha256").update(JSON.stringify(pack)).digest("hex");
  const media = new Map();
  const row = await prepareRevision({ _id, key: "synthetic", pack }, undefined, async (bytes) => {
    const sha = createHash("sha256").update(bytes).digest("hex");
    media.set(sha, bytes);
    return { sha, version: 1 };
  });
  assert.deepEqual(await readRevision(row, null, async (file) => media.get(file.sha)), pack);
  await assert.rejects(readRevision(row, null, async () => gzipSync(JSON.stringify(["invalid"]))));
});
