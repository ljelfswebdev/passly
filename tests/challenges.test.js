import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { randomBytes } from "node:crypto";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import {
  examLevels,
  challengeLabels,
  scenarioLabels,
} from "../src/lib/learning/challenge-fields.js";
import { validateChallenges } from "../src/lib/admin/challenges.js";
import { saveSite, siteFields, siteDocument } from "../src/lib/admin/site.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";
import { challengeRound, weeklyChallenge } from "../src/lib/learning/challenges.js";
import { start, submit, saveAnswer, owned, history } from "../src/lib/learning/attempts.js";
import { applyChange, project } from "../src/lib/learning/assessment.js";
import { guidance } from "../src/lib/learning/progression.js";
import { reviewQueue } from "../src/lib/learning/progress.js";
import {
  challengeLibrary,
  publish,
  assignments,
  assignmentIn,
} from "../src/lib/classroom/assignments.js";
import { register, startWork, answerWork, summaries } from "../src/lib/classroom/work.js";
import { createRoom, joinRoom } from "../src/lib/classroom/rooms.js";

const admin = { role: "admin", _id: "editor" };
const route = "cambridge-a2-key";
const labels = (fields) =>
  Object.fromEntries(Object.keys(fields).map((key) => [key, "test " + key]));
const challenges = {
  labels: labels(challengeLabels),
  levels: Object.fromEntries(
    Object.entries(examLevels).map(([route, level]) => [
      route,
      Array.from({ length: 4 }, (_, index) => ({
        ...labels(scenarioLabels),
        title: "case " + index,
        choices: "A|B|C",
        answer: "B",
        gap: "Q ___",
        accepted: "key",
        passage: "test one two three",
        writingGuide: "test written goal",
        speakingGuide: "test oral goal",
        writingModel: "test long response",
        ...(level === "C1" && { proof: "one|two|three" }),
      })),
    ]),
  ),
};
beforeEach(async () => {
  process.env.AUTH_SECRET = randomBytes(40).toString("hex");
  globalThis.__politestTestAdapter = testStore();
  await saveSite(admin, { version: 1, changes: { challenges } });
});

test("challenge exports restore the private bank and expose only display labels", async () => {
  assert.deepEqual((await siteFields()).challenges, challenges.labels);
  const invalid = structuredClone(challenges);
  invalid.levels[route][0].choices = "A|B|b";
  assert.throws(() => validateChallenges(invalid));
  const data = await exportContent(admin);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  assert.deepEqual((await siteDocument()).challenges, challenges);
});

test("weekly responses stay frozen, require each step, preserve drafts and exclude self-review from marks", async () => {
  const request = { mode: "challenge", route, path: "writing" };
  const owner = "learner";
  const now = Date.now();
  assert.notEqual(
    weeklyChallenge(challenges, route, now).index,
    weeklyChallenge(challenges, route, now + 604800000).index,
  );
  let a = await start(request, owner);
  assert.equal((await start(request, owner)).id, a.id);
  await assert.rejects(start({ ...request, caseIndex: 0 }, owner));
  await assert.rejects(submit(a.id, owner));
  await assert.rejects(owned(a.id, "other"));
  assert(!a.questions[1].prompt);
  const save = async (patch) =>
    (a = await saveAnswer(a.id, owner, null, { index: a.index, v: a.v, ...patch }));
  await assert.rejects(save({ nextIndex: 1 }));
  const stored = await owned(a.id, owner);
  for (const [index, q] of stored.questions.slice(0, -1).entries()) {
    assert(!a.questions[index].answer);
    await save({ commit: true, value: q.answer || q.accepted[0] });
    await save({ nextIndex: index + 1 });
  }
  const last = stored.questions.at(-1);
  await save({ saveDraft: true, value: "first" });
  await save({ saveDraft: true, value: "second", commit: true });
  assert.equal(a.drafts[last.id], "first");
  assert(!a.corrections[last.id] && !a.questions.at(-1).model);
  const result = await submit(a.id, owner, null, a.v);
  assert.equal(result.score.correct, 4);
  assert.equal(result.score.total, 4);
  assert.equal(result.score.review, 1);
  assert.equal(result.answers[last.id], "second");
  assert(!(await history(owner))[0].drafts);
  const timed = { ...stored, timed: true, index: 4 };
  assert.throws(() => applyChange(timed, { index: 4, value: "test", saveDraft: true }));
  assert(!project(timed).questions.at(-1).checklist);
});

test("progression distinguishes small samples, repeat attempts and assisted success", () => {
  const a = {
    _id: "a",
    mode: "focus",
    topic: "t",
    stage: "easy",
    format: "single",
    route,
    access: "free",
    submitted: 1000,
    score: { correct: 8, total: 10 },
  };
  const advice = (patch) =>
    guidance(
      { ...a, ...patch },
      [{ id: "t", access: "free", slug: "t", title: { en: "t" } }],
      null,
      challenges.labels,
    );
  assert.equal(advice({}).request.stage, "medium");
  for (const patch of [
    { repeat: true },
    { usedHints: true },
    { score: { correct: 1, total: 10 } },
    { score: { correct: 2, total: 2 } },
  ])
    assert.equal(advice(patch).request.mode, "tune");
  const item = { id: "a", key: "t/form", correct: true, helped: true, skill: "grammar" };
  const past = { ...a, usedHints: true, results: [item] };
  assert.equal(reviewQueue([past])[0].due, 86401000);
  const next = { ...a, submitted: 86402000, results: [{ ...item, id: "b", helped: false }] };
  assert.equal(reviewQueue([past, next])[0].interval, 1);
});

test("different errors change the bonus and recent unseen items come first", () => {
  for (const skill of ["language", "read"]) {
    const past = [{ submitted: 1, route, results: [{ id: "old", skill, correct: false }] }];
    const first = challengeRound(challenges, route, 0, "writing", past)[2];
    assert.equal(first.trainingSkill, skill);
    past.push({ submitted: 2, route, results: [{ id: first.id, skill, correct: false }] });
    const next = challengeRound(challenges, route, 0, "writing", past)[2];
    assert.equal(next.trainingSkill, skill);
    assert.notEqual(next.id, first.id);
  }
});

test("only a teacher can target a subgroup, and the register only counts its own work", async () => {
  const teacher = { _id: "teacher", role: "student", active: true, tierOverride: "teacher" };
  await store().save("users", teacher);
  const room = await createRoom(teacher, "Example");
  const { student } = await joinRoom(room.code, "One");
  const other = await joinRoom(room.code, "Two");
  const session = { room: other.room, student };
  const [item] = await challengeLibrary([{ id: route, level: "A2" }], "es");
  assert(!item.questions);
  const input = {
    room: room._id,
    tasks: [item],
    audience: [student.id],
    feedback: "manual",
    title: "Test",
  };
  await assert.rejects(publish({ ...teacher, tierOverride: "plus" }, input));
  await assert.rejects(publish(teacher, { ...input, audience: ["outside"] }));
  const { id } = await publish(teacher, input);
  const row = await assignmentIn(room, id);
  assert.equal((await assignments(room, other.student)).length, 0);
  const req = { assignment: id, task: row.tasks[0].id };
  await assert.rejects(startWork(other, req));
  const { id: workId } = await startWork(session, req);
  const work = await store().get("classWork", workId);
  let v = work.v;
  for (const [index, q] of work.questions.entries()) {
    const save = async (patch) =>
      (v = (await answerWork(session, workId, { index, v, ...patch })).v);
    await save({ commit: true, value: q.answer || q.accepted[0] });
    if (index < 2) await save({ nextIndex: index + 1 });
  }
  await answerWork(session, workId, { v }, true);
  const results = await summaries(room);
  assert(!results[0].answers && !results[0].results);
  const rows = register(other.room, row, results);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cells[0].done.independent, true);
});

test("a fresh item in an unrelated skill cannot displace a weak skill after a full rotation", () => {
  const past = challenges.levels[route].map((_, index) => ({
    submitted: index + 1,
    route,
    results: [{ id: route + "-mission-" + index + "-read", skill: "read", correct: false }],
  }));
  for (const path of ["writing", "speaking"]) {
    const round = challengeRound(challenges, route, 3, path, past);
    const focused = round.filter((q) => q.checkpoint);
    assert.deepEqual(
      focused.map((q) => q.trainingSkill),
      ["read", "read"],
    );
    assert.deepEqual(
      focused.map((q) => q.id),
      [route + "-mission-0-read", route + "-mission-1-read"],
    );
    assert.equal(round.at(-1).model, path === "writing" ? "test long response" : "test model");
    assert.ok(round.at(-1).prompt.endsWith(path === "writing" ? "written goal" : "oral goal"));
  }
});

test("fresh successes outweigh an older large paper, while assisted responses still need practice", () => {
  const old = {
    route,
    submitted: 1,
    results: Array.from({ length: 25 }, (_, id) => ({ skill: "language", correct: false, id })),
  };
  const history = [
    old,
    { route, submitted: 2, results: [{ id: "a", correct: true, skill: "language" }] },
    { route, submitted: 3, results: [{ id: "b", correct: true, skill: "language" }] },
    { route, submitted: 4, results: [{ id: "c", correct: true, skill: "read", helped: true }] },
    { ...old, route: "other", submitted: 5 },
    { ...old, team: true, submitted: 6 },
    { ...old, rehearsal: true, submitted: 7 },
  ];
  const checkpoints = challengeRound(challenges, route, 1, "writing", history).filter(
    (q) => q.checkpoint,
  );
  assert.deepEqual(
    checkpoints.map((q) => q.trainingSkill),
    ["read", "read"],
  );
});

test("two different weak skills get separate practice and old assignments retain their length", () => {
  const history = [
    {
      route,
      submitted: 10,
      results: [
        { id: "r", skill: "read", correct: false },
        { id: "l", skill: "language", correct: false },
      ],
    },
  ];
  const questions = challengeRound(challenges, route, 0, "speaking", history);
  assert.deepEqual(
    questions.filter((q) => q.checkpoint).map((q) => q.trainingSkill),
    ["read", "language"],
  );
  assert.equal(challengeRound(challenges, route, 0, "speaking", history, [], 4).length, 4);
});

test("the editor rejects incorrect B2 key words and C1 evidence from a different speaker", () => {
  const draft = structuredClone(challenges);
  const task = draft.levels["cambridge-b2-first"][0];
  task.gap = "Test KEY • ___";
  for (const invalid of [
    "key",
    "no supplied word",
    "key one two three four five",
    "key one two three don't",
  ]) {
    task.accepted = invalid;
    assert.throws(() => validateChallenges(draft));
  }
  task.accepted = "test key";
  const evidence = draft.levels["cambridge-c1-advanced"][0];
  evidence.passage = "A • one\nB • two\nC • three\nD • four";
  assert.throws(() => validateChallenges(draft));
  evidence.proof = "two|one|three";
  assert.deepEqual(validateChallenges(draft), draft);
});

test("members practise their missed paid lesson and restricted items stay scoped to their plan", async () => {
  const user = { role: "student", active: true, _id: "plus", tierOverride: "plus", route };
  const focus = await start(
    { mode: "focus", topic: "g05", format: "single", stage: "easy" },
    user._id,
    user,
  );
  await submit(focus.id, user._id, user);
  const a = await start({ mode: "challenge", route, path: "writing" }, user._id, user);
  const stored = await owned(a.id, user._id, user);
  assert.equal(stored.access, "plus");
  assert.deepEqual(
    stored.questions.filter((q) => q.checkpoint).map((q) => q.topicId),
    ["g05", "g05"],
  );
  const downgraded = { ...user, tierOverride: "free" };
  await assert.rejects(owned(a.id, user._id, downgraded));
  const alternate = await start(
    { mode: "challenge", route, path: "speaking" },
    user._id,
    downgraded,
  );
  const free = await owned(alternate.id, user._id, downgraded);
  assert.equal(free.access, "free");
  assert.ok(!free.questions.some((q) => q.topicId === "g05"));
});
