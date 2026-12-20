import assert from "node:assert/strict";
import test from "node:test";
import { testStore } from "./adapter.js";
import { synthetic } from "./fixtures.js";
import { describe } from "../src/lib/admin/catalogue.js";
import { exportContent, restoreContent, validateBackup } from "../src/lib/admin/backup.js";
import { validateBatch } from "../src/lib/admin/validation.js";
import { start, submit, saveAnswer, owned } from "../src/lib/learning/attempts.js";
import { saveSite } from "../src/lib/admin/site.js";
import { mockExams } from "../src/lib/learning/mocks.js";
import { recordingFor } from "../src/lib/learning/recording.js";

function sample(audioOnly = false) {
  const data = synthetic();
  const route = data.revisions.find((r) => r.pack.kind === "route").pack;
  const paper = data.revisions.find(
    (r) => r.pack.route === route.id && r.pack.access === "free",
  ).pack;
  route.level = "B1";
  route.samples = "https://example.test/sample";
  route.tips = ["Test advice"];
  paper.component = 0;
  const q = paper.questions[0];
  q.transcript = "Private transcript";
  q.audio = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(180)]).toString("base64");
  paper.mock = "Sample series";
  for (const item of paper.questions.slice(1, audioOnly ? undefined : 2)) {
    item.audioFrom = q.id;
  }
  data.fields.general.descriptor = "Sample descriptor";
  data.fields.instructions.related = "Related items";
  Object.assign(data.fields.listings.mocks, {
    nextPaper: "Next",
    bankTitle: "Bank",
    examProgress: "Parts",
  });
  for (const pack of [route, paper]) {
    const info = describe(pack);
    data.items[info.id] = { live: info, draft: info, status: "published" };
    data.revisions.find((r) => r.key === info.id)._id = info.hash;
  }
  return { data, paper, route, q };
}

test("listening metadata, audio and transcript survive a private editorial round trip", async () => {
  const { data, paper, q, route } = sample();
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  const output = await exportContent({ role: "admin" });
  validateBackup(output);
  assert.deepEqual(output.revisions.find((r) => r.key === paper.id).pack, paper);
  assert.deepEqual(output.revisions.find((r) => r.key === route.id).pack, route);
  const owner = "guest:test";
  const attempt = await start({ mode: "paper", slug: paper.slug }, owner);
  assert.ok(attempt.questions[0].hasAudio);
  assert.equal(attempt.questions[1].audioFrom, q.id);
  assert.ok(attempt.questions[1].hasAudio);
  assert.equal(
    (await recordingFor(attempt.id, paper.questions[1].id, owner)).toString("base64"),
    q.audio,
  );
  assert.equal(output.fields.general.descriptor, data.fields.general.descriptor);
  assert.equal(output.fields.listings.mocks.nextPaper, "Next");
  assert.equal(output.items[paper.id].live.mock, paper.mock);
  assert.equal(output.fields.instructions.related, "Related items");
  assert.doesNotMatch(JSON.stringify(attempt), /transcript|"audio"|Private transcript/);
  assert.equal((await recordingFor(attempt.id, q.id, owner)).toString("base64"), q.audio);
  await assert.rejects(recordingFor(attempt.id, q.id, "guest:other"), { status: 404 });
  await assert.rejects(recordingFor(attempt.id, "unknown", owner), { status: 404 });
  const result = await submit(attempt.id, owner);
  assert.equal(result.questions[0].transcript, q.transcript);
  assert.equal(result.questions[0].audio, undefined);
  await assert.rejects(recordingFor(attempt.id, q.id, "guest:other"), { status: 404 });
  assert.equal(result.questions[1].transcript, q.transcript);
  for (const field of ["related", "transcript"]) {
    const value = output.fields.instructions[field];
    delete output.fields.instructions[field];
    assert.throws(() => validateBackup(output));
    output.fields.instructions[field] = value;
  }
  delete output.fields.listings.mocks.nextPaper;
  assert.throws(() => validateBackup(output));
});

test("paper imports validate audio and its transcript together, component bounds and exam advice", () => {
  const { paper, q, route } = sample();
  for (const patch of [
    { audio: "not mp3" },
    { audio: undefined },
    { transcript: "" },
    { transcript: "<script>" },
  ]) {
    const copy = structuredClone(paper);
    copy.questions[0] = { ...q, ...patch };
    assert.throws(() => validateBatch(copy, [route]));
  }
  assert.throws(() => validateBatch({ ...paper, component: 20 }, [route]));
  assert.throws(() => validateBatch({ ...paper, mock: "<script>" }, [route]));
  for (const ref of ["other-paper", paper.questions[2].id, paper.questions[1].id]) {
    const copy = structuredClone(paper);
    copy.questions[1].audioFrom = ref;
    assert.throws(() => validateBatch(copy, [route]));
  }
  assert.throws(() => validateBatch({ ...route, tips: [] }));
  assert.throws(() => validateBatch({ ...route, level: "a9" }));
  assert.throws(() => validateBatch({ ...route, samples: "javascript:alert()" }));
});

test("only complete sets with one paper per component appear in order", () => {
  const profile = { id: "route", parts: [["A"], ["B"]] };
  const first = { mock: "Sample", routes: ["route"], component: 0, minutes: 45 };
  const second = { ...first, component: 1, minutes: 30 };
  const other = { ...second, routes: ["different"] };
  assert.deepEqual(mockExams([profile], [first, other]), []);
  assert.deepEqual(mockExams([profile], [first, first]), []);
  assert.deepEqual(mockExams([profile], [first, { ...second, mock: "Other" }]), []);
  const [exam] = mockExams([profile], [second, other, first]);
  assert.equal(exam.minutes, 75);
  assert.deepEqual(exam.parts, [first, second]);
});

test("a continuous paper keeps its timing and private audio through export and restore", async () => {
  const { paper, q, route, data } = sample();
  const frame = Buffer.alloc(96);
  frame.writeUInt32BE(0xfff344c4);
  q.audio = Buffer.concat([frame, frame]).toString("base64");
  for (const item of paper.questions.slice(1)) {
    item.audioFrom = q.id;
  }
  paper.minutes = 1;
  paper.programme = {
    continuous: "Test full",
    individual: "Test clip",
    help: "Test instructions",
    cues: [q.audio],
    order: [0, q.id, { frames: 2494 }, q.id],
  };
  const info = describe(paper);
  data.items[paper.id] = { live: info, draft: info, status: "published" };
  data.revisions.find((row) => row.key === paper.id)._id = info.hash;
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  const output = await exportContent({ role: "admin" });
  validateBackup(output);
  assert.deepEqual(output.revisions.find((row) => row.key === paper.id).pack, paper);

  const owner = "guest:full";
  const attempt = await start({ mode: "paper", slug: paper.slug }, owner);
  assert.equal(attempt.playback.continuous, paper.programme.continuous);
  assert.doesNotMatch(JSON.stringify(attempt), /"cues"|"order"|"audio"|Private transcript/);
  const full = await recordingFor(attempt.id, "complete", owner);
  assert.equal(full.length, 2500 * 96);
  assert.equal((await recordingFor(attempt.id, q.id, owner)).length, 192);
  await assert.rejects(recordingFor(attempt.id, "complete", "guest:other"), { status: 404 });

  for (const order of [
    [q.id, { frames: 2498 }],
    [0, q.id, { frames: 2493 }, q.id],
    [1, q.id, { frames: 2494 }, q.id],
    [0, "unknown", { frames: 2494 }, q.id],
    [0, q.id, { frames: -1 }, q.id],
    [0, q.id, { frames: 50000000 }, q.id],
  ]) {
    const programme = { ...paper.programme, order };
    assert.throws(() => validateBatch({ ...paper, programme }, [route]));
  }
  for (const patch of [{ help: "" }, { continuous: "<x>" }, { cues: ["malformed"] }]) {
    const programme = { ...paper.programme, ...patch };
    assert.throws(() => validateBatch({ ...paper, programme }, [route]));
  }
});

test("timed listening waits for playback, then keeps a single server deadline", async () => {
  const { data, paper, q } = sample(true);
  const db = testStore({ empty: true });
  globalThis.__politestTestAdapter = db;
  await restoreContent(data);
  const owner = "guest:listener";
  const options = { mode: "paper", slug: paper.slug, timed: true };
  const waiting = await start(options, owner);
  assert.equal(waiting.deadline, null);
  assert.equal(waiting.pendingAudioSeconds, paper.minutes * 60);
  await recordingFor(waiting.id, q.id, owner);
  const saved = await saveAnswer(waiting.id, owner, null, { v: waiting.v, index: 1, flag: true });
  assert.equal(saved.deadline, null);
  assert.equal((await owned(waiting.id, owner)).timed, true);
  const play = { startAudio: true, seconds: 1000000 };
  await assert.rejects(saveAnswer(waiting.id, "guest:other", null, play), { status: 404 });
  const before = Date.now();
  const [one, two] = await Promise.all([
    saveAnswer(waiting.id, owner, null, play),
    saveAnswer(waiting.id, owner, null, play),
  ]);
  assert.equal(one.deadline, two.deadline);
  assert.equal(one.v, two.v);
  assert.equal(one.pendingAudioSeconds, undefined);
  assert.equal(one.index, 1);
  assert.ok(one.flags[paper.questions[1].id]);
  const running = await owned(waiting.id, owner);
  assert.ok(running.started >= before);
  assert.equal(running.deadline - running.started, paper.minutes * 60000);
  const again = await saveAnswer(waiting.id, owner, null, play);
  assert.equal(again.deadline, one.deadline);
  assert.equal(again.v, one.v);
  await db.save("attempts", { ...running, deadline: Date.now() - 1000 }, running.v);
  assert.equal((await saveAnswer(waiting.id, owner, null, play)).submitted, true);
  const free = await start({ ...options, timed: false }, owner);
  assert.equal(free.pendingAudioSeconds, undefined);
  assert.equal((await saveAnswer(free.id, owner, null, play)).deadline, null);
});

test("the listening clock notice is editable, validated and restorable", async () => {
  const { data } = sample(true);
  const db = testStore({ empty: true });
  globalThis.__politestTestAdapter = db;
  await restoreContent(data);
  const admin = { role: "admin", _id: "test-admin" };
  const site = await db.get("site", "main");
  const instructions = { ...site.fields.instructions, audioClock: "Test clock notice" };
  await saveSite(admin, { version: site.v, changes: { instructions } });
  const snapshot = await exportContent(admin);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(snapshot);
  assert.equal(
    (await exportContent(admin)).fields.instructions.audioClock,
    instructions.audioClock,
  );
  snapshot.fields.instructions.audioClock = "<script>";
  assert.throws(() => validateBackup(snapshot));
});

test("listening list controls are editable, validated together and restorable", async () => {
  const { data } = sample(true);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  const admin = { role: "admin", _id: "test-admin" };
  const { listings } = data.fields;
  const controls = { showMore: "Test expand", showLess: "Test collapse" };
  const listening = { ...listings.listening, ...controls };
  const save = (values) =>
    saveSite(admin, { version: 1, changes: { listings: { ...listings, listening: values } } });
  await assert.rejects(save({ ...listening, showMore: " " }));
  await assert.rejects(save({ ...listening, showLess: "<script>" }));
  await save(listening);
  const snapshot = await exportContent(admin);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(snapshot);
  assert.deepEqual((await exportContent(admin)).fields.listings.listening, listening);
  delete snapshot.fields.listings.listening.showLess;
  assert.throws(() => validateBackup(snapshot));
});
