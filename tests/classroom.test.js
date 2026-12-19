import { dashboardData, pollProgress, progressToken } from "../src/lib/classroom/progress.js";
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { randomBytes } from "node:crypto";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { saveSite, siteFields } from "../src/lib/admin/site.js";
import { exportContent, restoreContent, validateBackup } from "../src/lib/admin/backup.js";
import { classroomLabels } from "../src/lib/classroom/labels.js";
import { teacherAccount, isTeacher, hasPlus } from "../src/lib/billing/access.js";
import { confirmPrice } from "../src/lib/billing/prices.js";
import { setStudentTier } from "../src/lib/admin/students.js";
import {
  joinRoom,
  member,
  roomByCode,
  studentToken,
  createRoom,
  teacherRoom,
  manageRoom,
} from "../src/lib/classroom/rooms.js";
import {
  studentName,
  shortName,
  memberships,
  cleanMemberships,
} from "../src/lib/classroom/identity.js";
import {
  assignments,
  assignmentIn,
  manageAssignment,
  duplicateRoom,
  publish,
  released,
  closed,
} from "../src/lib/classroom/assignments.js";
import {
  startWork,
  studentWork,
  answerWork,
  grade,
  summaries,
  register,
  csvReport,
} from "../src/lib/classroom/work.js";
import { readPublished } from "../src/lib/admin/catalogue.js";
import { project } from "../src/lib/learning/assessment.js";

const admin = { role: "admin", _id: "admin" };
const active = { role: "student", active: true };
let teacher, other, student, room;
beforeEach(async () => {
  process.env.AUTH_SECRET = randomBytes(42).toString("hex");
  globalThis.__politestTestAdapter = testStore();
  const make = (id, tierOverride) =>
    store().save("users", { ...active, _id: id, email: id + "@example.test", tierOverride });
  teacher = await make("teacher", "teacher");
  other = await make("other", "teacher");
  student = await make("pupil");
  room = await createRoom(teacher, "Class A");
});

async function assign(options = {}) {
  const data = {
    title: "Lesson one",
    room: room._id,
    tasks: [{ id: "g05", stage: "easy" }],
    feedback: "manual",
    ...options,
  };
  const { id } = await publish(teacher, data);
  return assignmentIn(room, id);
}
const launch = (session, row, retry = false) =>
  startWork(session, { assignment: row._id, task: row.tasks[0].id, retry });

test("teacher purchase and override are separate from the administrative role", async () => {
  assert.equal(isTeacher({ ...student, accountType: "teacher" }), false);
  assert.equal(teacherAccount({ ...student, accountType: "teacher" }), true);
  assert.equal(hasPlus(teacher), true);
  assert.equal(
    (await confirmPrice({ amount: 1299, plan: "teacher", version: 0 }, true)).amount,
    1299,
  );
  await assert.rejects(confirmPrice({ amount: 299, plan: "plus" }, true));
  await assert.rejects(confirmPrice({ amount: 1299, plan: "teacher", version: 0 }, false));
  await assert.rejects(createRoom(student, "Test"), { status: 403 });
  await assert.rejects(teacherRoom(other, room._id), { status: 404 });
  await assert.rejects(exportContent(teacher), { status: 403 });
  await assert.rejects(setStudentTier(other, { id: student._id, tier: "teacher", version: 1 }), {
    status: 403,
  });
  await setStudentTier(admin, { id: student._id, tier: "teacher", version: 1 });
  assert.equal(isTeacher(await store().get("users", student._id)), true);
  await setStudentTier(admin, { id: teacher._id, tier: "auto", version: 1 });
  assert.equal(await roomByCode(room.code), null);
});

test("guest identity and signed-in memberships do not cross over", async () => {
  assert.match(room.code, /^[0-9]{8}$/);
  assert.equal(shortName("María Pérez L."), "María P.");
  assert.equal(studentName("Luís c"), "Luís C.");
  assert.throws(() => studentName("Full Surname"));
  assert.throws(() => studentName("email@example.test"));
  const guest = await joinRoom(room.code, "Alex B");
  assert.match(guest.pin, /^\d{8}$/);
  assert.equal(guest.student.pin, undefined);
  await assert.rejects(joinRoom(room.code, "alex b."), { status: 409 });
  await assert.rejects(joinRoom(room.code, "Alex B", "00000000"), { status: 403 });
  assert.equal((await joinRoom(room.code, "Alex B", guest.pin)).student.id, guest.student.id);
  const registered = await joinRoom(room.code, "Sam", undefined, student);
  assert.equal(registered.pin, undefined);
  assert.equal((await memberships(student._id)).length, 1);
  const live = await roomByCode(room.code);
  assert.equal(member(live, studentToken(live, guest.student.id)).id, guest.student.id);
  assert.equal(member(live, studentToken(live, registered.student.id)), undefined);
  assert.equal(
    (await joinRoom(room.code, "Sam", undefined, student)).student.id,
    registered.student.id,
  );
  await cleanMemberships(student._id);
  assert.equal((await roomByCode(room.code)).students.length, 1);
  await manageRoom(teacher, { room: room._id, action: "rotate" });
  assert.equal(await roomByCode(room.code), null);
});

test("identical questions, hidden keys, saved attempts, retries and feedback release", async () => {
  const row = await assign();
  const first = await joinRoom(room.code, "Alex");
  const second = await joinRoom(room.code, "Blair");
  const a = await launch(first, row),
    b = await launch(second, row);
  assert.equal((await launch(first, row)).id, a.id);
  await assert.rejects(studentWork(second, a.id), { status: 404 });
  const firstWork = (await studentWork(first, a.id)).work;
  const secondWork = (await studentWork(second, b.id)).work;
  assert.deepEqual(
    firstWork.questions.map((q) => q.id),
    secondWork.questions.map((q) => q.id),
  );
  const q = firstWork.questions[0];
  if (q.options) assert.notEqual(q.answer, secondWork.questions[0].answer);
  assert.equal(project(firstWork).questions[0].answer, undefined);
  const draft = await answerWork(first, a.id, {
    index: 0,
    value: q.answer || "",
    commit: true,
    v: 1,
  });
  assert.deepEqual(draft.corrections, {});
  await assert.rejects(answerWork(first, a.id, { v: 1 }, true), { status: 409 });
  const receipt = await answerWork(first, a.id, { v: 2, score: 1000 }, true);
  assert.deepEqual(receipt, { id: a.id, submitted: true });
  assert.equal((await launch(first, row, true)).id, a.id);
  assert.equal(released(row), false);
  const live = await roomByCode(room.code);
  const results = await summaries(live);
  const entries = register(live, row, results);
  assert.equal(entries.find((r) => r.student.name === "Alex").completed, 1);
  assert.equal(entries.find((r) => r.student.name === "Blair").completed, 0);
  assert.equal(results[0].questions, undefined);
  const csv = csvReport({ ...live, name: "=1+2" }, [row], results, (await siteFields()).classroom);
  assert.ok(csv.includes("'=1+2") && csv.includes("Alex") && csv.includes("Blair"));
  assert.ok(!csv.includes("example.test") && !csv.includes(first.student.pinHash));
  await manageAssignment(teacher, { room: room._id, assignment: row._id, action: "release" });
  assert.ok(released(await assignmentIn(room, row._id)));
  await manageAssignment(teacher, { room: room._id, assignment: row._id, action: "close" });
  await assert.rejects(answerWork(second, b.id, { v: 1 }, true), { status: 403 });
  assert.ok(closed({ ...row, deadline: Date.now() - 10 }));
  assert.ok(released({ ...row, feedback: "after", deadline: Date.now() - 10 }));
  await assert.rejects(assign({ feedback: "after" }));
  await assert.rejects(assign({ tasks: [{ id: "missing" }] }));
  const retry = await assign({ retries: true, feedback: "immediate" });
  const current = await launch(first, retry);
  await answerWork(first, current.id, { v: 1 }, true);
  assert.notEqual((await launch(first, retry, true)).id, current.id);
  await manageRoom(teacher, { room: room._id, action: "remove", student: first.student.id });
  assert.equal((await summaries(room)).length, 1);
});

test("manual reviews, copying and archiving keep identities and results isolated", async () => {
  const paper = (await readPublished()).papers.find((p) => p.id === "cambridge-lectura-01");
  const row = await assign({ tasks: [{ id: paper.id }] });
  const guest = await joinRoom(room.code, "Lia");
  const { id } = await launch(guest, row);
  await answerWork(guest, id, { v: 1 }, true);
  const { work } = await studentWork(guest, id);
  const question = work.questions.find((q) => q.type === "writing").id;
  const input = {
    room: room._id,
    work: id,
    version: work.v,
    question,
    correct: true,
    comment: "Good",
  };
  await assert.rejects(grade(other, input), { status: 404 });
  await grade(teacher, input);
  const { work: graded } = await studentWork(guest, id);
  assert.equal(graded.score.correct, 1);
  assert.equal(graded.score.review, work.score.review - 1);
  const copy = await duplicateRoom(teacher, { room: room._id, name: "Copy" });
  const cloned = await teacherRoom(teacher, copy.id);
  assert.equal(cloned.students.length, 0);
  assert.equal((await summaries(cloned)).length, 0);
  assert.equal((await assignments(cloned)).length, 1);
  assert.notEqual(cloned.code, room.code);
  await manageRoom(teacher, { room: room._id, action: "archive" });
  assert.equal(await roomByCode(room.code), null);
  await manageRoom(teacher, { room: room._id, action: "restore" });
  assert.equal((await roomByCode(room.code)).students.length, 1);
});

test("enforce classroom and student limits", async () => {
  for (let n = 1; n < 20; n++) await createRoom(teacher, "Class " + n);
  await assert.rejects(createRoom(teacher, "Overflow"), { status: 409 });
  for (let n = 0; n < 50; n++)
    await joinRoom(room.code, "Test" + String.fromCharCode(65 + Math.floor(n / 26), 65 + (n % 26)));
  await assert.rejects(joinRoom(room.code, "Extra"), { status: 409 });
});

test("classroom editorial copy restores without classes, students or submissions", async () => {
  const classroom = Object.fromEntries(Object.keys(classroomLabels).map((k) => [k, "Test " + k]));
  await saveSite(admin, { version: 1, changes: { classroom } });
  const exportData = await exportContent(admin);
  assert.equal(exportData.classes, undefined);
  const broken = structuredClone(exportData);
  broken.fields.classroom.student = "";
  assert.throws(() => validateBackup(broken));
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(exportData);
  assert.deepEqual((await siteFields()).classroom, classroom);
});

test("teachers can pick a specific format, each easy round or the entire difficulty", async () => {
  const { exerciseOptions, questionsFor } = await import("../src/lib/classroom/assignments.js");
  const input = { room: room._id, id: "g05" };
  await assert.rejects(exerciseOptions(other, input), { status: 404 });
  const { hash, options } = await exerciseOptions(teacher, input);
  const groups = options.easy.filter((row) => row.format);
  assert.equal(groups.length, 8);
  assert.deepEqual(options.hard.find((row) => row.format === "gap").counts, [10, 10, 10]);
  assert.equal(options.selfTest.length, 1);
  const tasks = groups.flatMap(({ format, counts }) =>
    counts.map((count, round) => ({ id: "g05", stage: "easy", format, round, hash })),
  );
  assert.equal(tasks.length, 32);
  const row = await assign({ tasks });
  const settings = await siteFields();
  const ids = new Set();
  for (const task of row.tasks) {
    const { questions } = await questionsFor(task, settings);
    assert.equal(questions.length, 10);
    for (const q of questions) {
      assert.equal(q.stage, "easy");
      assert.equal(q.type, task.format);
      ids.add(q.id);
    }
  }
  assert.equal(ids.size, 320);
  for (const invalid of [
    [tasks[0], tasks[0]],
    [{ ...tasks[0], round: 4 }],
    [{ ...tasks[0], round: -1 }],
    [{ ...tasks[0], hash: "stale" }],
  ]) {
    await assert.rejects(assign({ tasks: invalid }), { status: 422 });
  }
});

test("a whole class can join together and retry starts and submissions safely", async () => {
  const row = await assign();
  const entries = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      joinRoom(room.code, "Test" + String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26))),
    ),
  );
  assert.equal((await roomByCode(room.code)).students.length, 30);
  await Promise.all(
    entries.map(async (participant) => {
      const [a, b] = await Promise.all([launch(participant, row), launch(participant, row)]);
      assert.equal(a.id, b.id);
      const current = (await studentWork(participant, a.id)).work;
      const input = {
        index: 0,
        value: current.questions[0].answer || "",
        commit: true,
        v: current.v,
        request: "same-save",
      };
      const drafts = await Promise.all([
        answerWork(participant, a.id, input),
        answerWork(participant, b.id, input),
      ]);
      assert.equal(drafts[0].v, drafts[1].v);
      const send = () => answerWork(participant, a.id, { v: drafts[0].v }, true);
      const [left, right] = await Promise.all([send(), send()]);
      assert.deepEqual(left, right);
      assert.equal(left.submitted, true);
    }),
  );
  assert.equal((await summaries(room)).length, 30);
});

test("teacher account removal cannot erase a register that still contains pupils", async () => {
  const { assertNoClassRecords } = await import("../src/lib/classroom/identity.js");
  const member = await joinRoom(room.code, "Guest");
  await assert.rejects(assertNoClassRecords(teacher._id), { status: 409 });
  await manageRoom(teacher, { action: "archive", room: room._id });
  await assert.rejects(assertNoClassRecords(teacher._id), { status: 409 });
  await manageRoom(teacher, { action: "remove", room: room._id, student: member.student.id });
  await assertNoClassRecords(teacher._id);
});

test("progress polling respects ownership, joins, answer counts and submission", async () => {
  const row = await assign();
  const poll = async () => (await pollProgress(teacher, room._id, row._id)).token;
  await assert.rejects(pollProgress(other, room._id, row._id), { status: 404 });
  await assert.rejects(pollProgress(student, room._id, row._id), { status: 403 });
  const empty = await poll();
  const session = await joinRoom(room.code, "Taylor");
  assert.notEqual(await poll(), empty);
  const { id } = await launch(session, row);
  const work = (await studentWork(session, id)).work;
  const first = await poll();
  const value = work.questions[0].answer;
  await assert.rejects(answerWork(session, id, { index: 0, value, v: 1, nextIndex: -1 }));
  const draft = await answerWork(session, id, { index: 0, value, v: 1, nextIndex: 1 });
  assert.equal(draft.index, 1);
  const second = await poll();
  assert.notEqual(second, first);
  const same = await answerWork(session, id, { index: 1, v: draft.v });
  assert.equal(same.v, draft.v);
  const back = await answerWork(session, id, { index: 0, v: draft.v });
  assert.equal(await poll(), second);
  await answerWork(session, id, { v: back.v }, true);
  assert.notEqual(await poll(), second);
  const rooms = [await teacherRoom(teacher, room._id)];
  const { tasks, works } = await dashboardData(rooms);
  assert.equal(progressToken(rooms, tasks, works), await poll());
  assert.deepEqual(await pollProgress(teacher), { token: await poll() });
});
