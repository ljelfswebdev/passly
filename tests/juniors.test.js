import assert from "node:assert/strict";
import test from "node:test";
import {
  byDifficulty,
  lessonSearch,
  lessonSequence,
  teachingFormats,
} from "../src/lib/classroom/planning.js";
import { planningLabels } from "../src/lib/classroom/labels.js";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { juniorLabels } from "../src/lib/learning/junior-labels.js";
import { wordPath, inGrid, juniorRoutes } from "../src/lib/learning/juniors.js";
import { check, project } from "../src/lib/learning/assessment.js";
import { matchesFormat } from "../src/lib/learning/exercises.js";
import { freezeRound, owned, start, saveAnswer } from "../src/lib/learning/attempts.js";
import { permitted, isTeacher } from "../src/lib/billing/access.js";
import { confirmPrice } from "../src/lib/billing/prices.js";
import { exportContent, restoreContent, validateBackup } from "../src/lib/admin/backup.js";
import { validatePaper } from "../src/lib/admin/validation.js";
import { catalogue, editorial, preview } from "../src/lib/admin/catalogue.js";
import { saveSite } from "../src/lib/admin/site.js";
import { createRoom, joinRoom } from "../src/lib/classroom/rooms.js";
import { assignmentIn, publish, released } from "../src/lib/classroom/assignments.js";
import { startWork, studentWork, answerWork } from "../src/lib/classroom/work.js";

const staff = { _id: "editor", role: "admin" };
const student = (tierOverride) => ({
  _id: tierOverride,
  role: "student",
  active: true,
  tierOverride,
});
const route = juniorRoutes[0];
const profile = {
  kind: "route",
  schemaVersion: 1,
  id: route,
  level: "Starters",
  short: "Test",
  title: "Junior test",
  url: "https://example.test/",
  description: "Test",
  condition: "Test",
  parts: [["A", "B", "C"]],
};
const grid = ["ABC", "DEF", "GHI"];
const help = "Test instruction";
const feedback = { en: "Example", es: "Muestra" };
const paper = {
  id: "fixture-game",
  slug: "fixture-game",
  kind: "paper",
  schemaVersion: 1,
  access: "plus",
  route,
  component: 0,
  minutes: 3,
  title: "Test game",
  description: "Test",
  questions: [
    {
      id: "fixture-game-a",
      type: "gap",
      group: "A",
      prompt: "First",
      feedback,
      accepted: ["AEI"],
      play: { kind: "hunt", grid, help },
    },
    {
      id: "fixture-game-b",
      type: "single",
      group: "B",
      prompt: "Second",
      feedback,
      answer: "b",
      options: [
        { id: "a", text: "blue" },
        { id: "b", text: "green" },
      ],
      play: { kind: "paint", part: "head", help },
    },
  ],
};
async function publishPack(pack) {
  const raw = JSON.stringify(pack);
  const { token } = await preview(staff, raw, "update");
  await preview(staff, raw, "update", token);
  const { v } = await catalogue();
  await editorial(staff, { action: "review", id: pack.id, version: v });
  await editorial(staff, { action: "publish", id: pack.id, version: v + 1, confirmed: true });
}
test("junior levels are separate from adult A2 even when a learner changes their profile", async () => {
  globalThis.__politestTestAdapter = testStore();
  const standard = { access: "plus", routes: ["cambridge-a2-key"] };
  const teacher = student("teacher");
  const junior = { ...student("juniors"), route: "cambridge-a2-key" };
  assert.equal(permitted(standard, teacher), true);
  assert.equal(permitted(standard, junior), false);
  assert.equal(isTeacher(junior), false);
  for (const id of juniorRoutes) {
    const item = { access: "plus", routes: [id] };
    assert.equal(permitted(item, junior), true);
    assert.equal(permitted(item, student("plus")), false);
    assert.equal(permitted(item, teacher), true);
    assert.equal(permitted({ ...item, access: "free" }, null), true);
  }
  assert.equal((await confirmPrice({ plan: "juniors", version: 0, amount: 399 })).plan, "juniors");
  await assert.rejects(confirmPrice({ plan: "juniors", version: 0, amount: 99 }));
  await assert.rejects(confirmPrice({ plan: "juniors", version: 0, amount: 399, code: "test" }));
});
test("word paths use complete lines and authoring rejects missing words or unknown paint targets", () => {
  assert.deepEqual(wordPath(3, 6, 2), [6, 4, 2]);
  assert.deepEqual(wordPath(3, 0, 5), []);
  assert.equal(inGrid(grid, "CDE"), false);
  assert.equal(inGrid(grid, "GDA"), true);
  assert.equal(check(paper.questions[0], "AEI"), true);
  for (const change of [
    (q) => (q[0].accepted = ["ABCX"]),
    (q) => (q[0].play.grid = ["ABC", "DEF", "GH"]),
    (q) => (q[0].play.answer = "AEI"),
    (q) => (q[1].play.part = "unknown"),
    (q) => (q[1].options[0].text = "not-a-colour"),
    (q) => (q[1].play.help = "<tag>"),
  ]) {
    const copy = structuredClone(paper);
    change(copy.questions);
    assert.throws(() => validatePaper(copy, [profile]));
  }
});
test("admin restore, individual checks and class assignments keep Juniors answers private", async () => {
  globalThis.__politestTestAdapter = testStore();
  process.env.AUTH_SECRET = "synthetic-classroom-test-only-0000000000";
  const labels = Object.fromEntries(Object.keys(juniorLabels).map((key) => [key, "test " + key]));
  await saveSite(staff, { version: 1, changes: { juniors: labels } });
  if (!(await catalogue()).items[route]) await publishPack(profile);
  await publishPack(paper);
  const snapshot = await exportContent(staff);
  const names = Object.keys(planningLabels);
  const additions = Object.fromEntries(names.map((name) => [name, "Sample " + name]));
  Object.assign(snapshot.fields.classroom, additions);
  if (snapshot.fields.teacherEnglish) Object.assign(snapshot.fields.teacherEnglish, additions);
  snapshot.fields.classroom.pictureGame = "";
  assert.throws(() => validateBackup(snapshot));
  snapshot.fields.classroom.pictureGame = additions.pictureGame;
  snapshot.fields.juniors.hunt = "";
  assert.throws(() => validateBackup(snapshot));
  snapshot.fields.juniors.hunt = labels.hunt;
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(snapshot);
  const restored = await exportContent(staff);
  assert.deepEqual(restored.fields.juniors, labels);
  for (const name of names) assert.equal(restored.fields.classroom[name], additions[name]);
  assert.deepEqual(restored.revisions.find((row) => row.key === paper.id).pack, paper);
  const task = { mode: "paper", slug: paper.slug };
  await assert.rejects(start(task, "anonymous", null), { status: 403 });
  await assert.rejects(start(task, "plus", student("plus")), { status: 403 });
  const junior = student("juniors");
  const trial = await start(task, junior._id, junior);
  const [hunt, paint] = trial.questions;
  assert.equal(hunt.accepted, undefined);
  assert.equal(paint.answer, undefined);
  assert.equal(paint.play.part, "head");
  await assert.rejects(owned(trial.id, junior._id, student("plus")), { status: 403 });
  await assert.rejects(
    saveAnswer(trial.id, junior._id, junior, { index: 0, value: "CDE", v: trial.v }),
  );
  const result = await saveAnswer(trial.id, junior._id, junior, {
    index: 0,
    value: "AEI",
    v: trial.v,
    commit: true,
  });
  assert.equal(result.corrections[hunt.id].correct, true);
  const teacher = await store().save("users", student("teacher"));
  const room = await createRoom(teacher, "Sample");
  assert.equal((await start(task, teacher._id, teacher)).questions.length, paper.questions.length);
  await assert.rejects(
    publish(teacher, {
      room: room._id,
      title: "Stale",
      feedback: "manual",
      tasks: [{ id: paper.id, hash: "old" }],
    }),
    { status: 422 },
  );
  const job = await publish(teacher, {
    room: room._id,
    title: "Task",
    feedback: "manual",
    tasks: [{ id: paper.id }],
  });
  const row = await assignmentIn(room, job.id);
  assert.equal(released(row), false);
  const session = { room, student: (await joinRoom(room.code, "Leo")).student };
  const { id } = await startWork(session, { assignment: row._id, task: row.tasks[0].id });
  await assert.rejects(startWork(session, { assignment: row._id, task: paper.id }), {
    status: 404,
  });
  const other = await createRoom(teacher, "Other");
  await assert.rejects(
    startWork(
      { room: other, student: (await joinRoom(other.code, "Sam")).student },
      { assignment: row._id, task: row.tasks[0].id },
    ),
    { status: 404 },
  );
  const peer = { room, student: (await joinRoom(room.code, "Eve")).student };
  await assert.rejects(studentWork(peer, id), { status: 404 });
  assert.notEqual((await startWork(peer, { assignment: row._id, task: row.tasks[0].id })).id, id);
  await assert.rejects(start(task, session.student.id, null), { status: 403 });
  const { work } = await studentWork(session, id);
  const q = project(work).questions[1];
  assert.equal(q.answer, undefined);
  const saved = await answerWork(session, id, {
    index: 1,
    value: q.options.find((o) => o.text === "green").id,
    v: work.v,
    commit: true,
  });
  assert.deepEqual(saved.corrections, {});
  await answerWork(session, id, { v: saved.v }, true);
  assert.equal((await studentWork(session, id)).work.score.correct, 1);
});

test("grammar choice excludes memory and picture games unless selected directly", () => {
  for (const kind of ["memory", "picture"]) {
    const q = { type: "single", play: { kind } };
    assert.equal(matchesFormat(q, "single"), false);
    assert.equal(matchesFormat(q, "single", kind), true);
    assert.equal(matchesFormat(q, "pairs", kind), false);
  }
  assert.equal(matchesFormat({ type: "single", play: { kind: "voice" } }, "single"), true);
  assert.equal(matchesFormat({ type: "single" }, "single"), true);
});

test("junior rounds shuffle cards, preserve their explanations and prevent three same-position wins", () => {
  const row = {
    type: "single",
    play: { kind: "memory" },
    answer: "a",
    options: [
      { id: "a", text: "first" },
      { id: "b", text: "second" },
      { id: "c", text: "third" },
    ],
    reasons: ["first", "second", "third"],
  };
  const questions = freezeRound(Array(50).fill(row));
  const positions = questions.map((q) => q.options.findIndex((o) => o.id === q.answer));
  for (const [index, q] of questions.entries()) {
    assert.equal(q.options[positions[index]].text, "first");
    assert.deepEqual(
      q.reasons,
      q.options.map((o) => o.text),
    );
    assert.equal(check(q, q.answer), true);
    if (index >= 2) assert.ok(new Set(positions.slice(index - 2, index + 1)).size > 1);
  }
  assert.equal(row.options[0].id, "a");
  assert.equal(new Set(questions.flatMap((q) => q.options.map((o) => o.id))).size, 150);
});

test("teacher plans distinguish games and only use available activities at one stage", () => {
  const questions = ["picture", "voice", "memory", "hunt"].map((kind) => ({
    type: kind === "hunt" ? "gap" : "single",
    stage: "easy",
    play: { kind },
  }));
  questions.push({ type: "arrange", stage: "hard", play: { kind: "voice" } });
  const stages = byDifficulty({ topic: { level: "Starters" }, questions });
  assert.deepEqual(stages.easy, ["picture", "single", "memory", "hunt"]);
  assert.deepEqual(stages.hard, ["arrange"]);
  assert.equal(byDifficulty({ topic: { level: "A2" }, questions }), undefined);
  assert.equal(teachingFormats({ memoryGame: "A", pictureGame: "B", wordGame: "C" }).hunt, "C");
  const groups = stages.easy.map((format) => ({ format, rounds: [format + "1", format + "2"] }));
  assert.deepEqual(lessonSequence(groups, "easy"), ["picture1", "memory1", "single1"]);
  for (const stage of ["medium", "hard", "selfTest"])
    assert.deepEqual(lessonSequence(groups, stage), []);
});

test("lesson search combines both languages, levels and contexts regardless of accents or separators", () => {
  const fields = ["Action · School", "Acción · Escuela", "Level A"];
  assert(lessonSearch("action school")(...fields));
  assert(lessonSearch("accion school level")(...fields));
  assert(lessonSearch("")(...fields));
  assert(!lessonSearch("action home")(...fields));
});
