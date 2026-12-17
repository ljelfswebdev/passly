import test from "node:test";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { start, owned, importWorksheet, saveAnswer } from "../src/lib/learning/attempts.js";
import { worksheet } from "../src/lib/learning/worksheet.js";
import { coachControls } from "../src/lib/learning/coach-labels.js";
import {
  earnedCertificates,
  familySummary,
  readiness,
  weeklyReport,
  priorities,
} from "../src/lib/learning/insights.js";
import { authenticate } from "../src/lib/auth.js";
import { store } from "../src/lib/db.js";

const user = { _id: "test-student", route: "cambridge-a2-key", goal: 3, zone: "Europe/Madrid" };
const now = Date.parse("2026-12-17T12:00:00Z");

test("daily setup validates real dates, time choices, and routes and leaves unrelated fields intact", async () => {
  globalThis.__politestTestAdapter = testStore();
  const saved = await store().save("users", { ...user, preference: "both" });
  const input = { route: "unknown", examDate: "2027-06-08", studyMinutes: "5" };
  for (const patch of [{ route: "missing" }, { studyMinutes: "45" }, { examDate: "2027-02-29" }]) {
    await assert.rejects(authenticate("study-plan", { ...input, ...patch }, saved));
  }
  await assert.rejects(authenticate("study-plan", input, null), { status: 401 });
  await authenticate("study-plan", input, saved);
  const row = await store().get("users", user._id);
  assert.equal(row.preference, "both");
  assert.equal(row.studyMinutes, 5);
  assert.equal(row.examDate, input.examDate);
  assert.equal(row.route, "unknown");
});

test("readiness uses latest independent evidence once and weekly reports respect local Mondays", () => {
  const route = user.route;
  const data = {
    profiles: [{ id: route, parts: [["Reading"], ["Listening"]] }],
    papers: [
      { id: "r", component: 0, title: "Reading" },
      { id: "l", component: 1, hasAudio: true },
    ],
  };
  const row = {
    mode: "paper",
    source: "r",
    route,
    submitted: 2,
    score: { correct: 4, total: 5 },
    localDay: "2026-12-14",
  };
  const rows = [
    row,
    { ...row, submitted: 1, localDay: "2026-12-13", score: { correct: 1, total: 5 } },
    { ...row, submitted: 4, usedHints: true, score: { correct: 5, total: 5 } },
    { ...row, source: "l", score: { correct: 1, total: 4 } },
    { ...row, route: "different", source: "other", score: { total: 0, correct: 0, review: 2 } },
  ];
  const skills = readiness(data, rows, route);
  assert.deepEqual(
    skills.map((s) => [s.category, s.percent]),
    [
      ["listening", 25],
      ["reading", 80],
    ],
  );
  const report = weeklyReport(rows, now, user.zone);
  assert.equal(report.current.sessions, 4);
  assert.equal(report.prior.sessions, 1);
  assert.equal(report.current.days, 1);
  assert.equal(report.prior.percent, 20);
});

test("family totals stay within a single junior route and recurring errors reflect available practice", () => {
  const route = "cambridge-starters";
  const data = {
    profiles: [{ id: route, short: "Starters" }],
    lessons: [
      { id: "t", title: { en: "Example" }, slug: "topic", routes: [route], access: "free" },
    ],
  };
  const result = { key: "t/form", id: "one", topic: "t", objective: "form", correct: false };
  const row = {
    _id: "a",
    route,
    submitted: now - 2000,
    results: [result],
    access: "free",
    localDay: "2026-12-17",
    answers: { private: "hidden" },
  };
  const history = [
    { ...row, _id: "b", submitted: now },
    row,
    { ...row, _id: "z", route: user.route, results: [] },
  ];
  const child = { ...user, route };
  const family = familySummary(data, history, child, now);
  assert.equal(family.sessions, 2);
  assert.equal(family.week.days, 1);
  assert.doesNotMatch(JSON.stringify(family), /hidden|answers|private/);
  assert.equal(familySummary(data, [], user, now), null);
  const [target] = priorities(data, history, child, now);
  assert.equal(target.count, 2);
  assert.equal(target.request.objective, "form");
  assert.equal(priorities(data, history, user, now).length, 0);
});

test("only completed topic stages or complete exams earn a printable certificate", () => {
  const data = { profiles: [], papers: [], lessons: [{ id: "lesson", title: { en: "Topic" } }] };
  const rows = ["easy", "medium", "hard", "selfTest"].map((stage, i) => ({
    mode: "lesson",
    topic: "lesson",
    stage,
    run: i,
    part: 0,
    submitted: i + 1,
    score: { correct: 7, blank: 0, total: 10 },
  }));
  assert.equal(earnedCertificates(data, rows.slice(0, 3)).length, 0);
  assert.deepEqual(earnedCertificates(data, rows), [
    { id: "lesson", kind: "tema", title: "Topic", date: 4 },
  ]);
  rows[1].score.blank = 10;
  assert.equal(earnedCertificates(data, rows).length, 0);
});

test("offline worksheet excludes secrets, binds submissions to their owner and protects newer progress", async () => {
  globalThis.__politestTestAdapter = testStore();
  const input = { mode: "offline", topic: "g01" };
  await assert.rejects(start(input, "guest"), { status: 401 });
  await assert.rejects(start({ ...input, topic: "g04" }, user._id, user), { status: 404 });
  const a = await start(input, user._id, user);
  const html = worksheet({ ...a, title: "<script>bad</script>" }, coachControls());
  assert.doesNotMatch(html, /test-student|<script>bad|feedback|accepted|answerKey|https?:/);
  assert.match(html, /&lt;script&gt;/);
  assert.equal(html.match(/<fieldset/g).length, a.questions.length);
  // Exercise the generated handler without sending answers or writing a download to disk.
  const [, id, version] = html.match(/data-id="([^"]+)" data-version="(\d+)"/);
  const choices = new Map();
  for (const [, name, value] of html.matchAll(/name="(q\d+)" value="([^"]+)"/g)) {
    if (!choices.has(name)) choices.set(name, value);
  }
  let handler;
  let download;
  const form = {
    dataset: { id, version },
    addEventListener(type, listener) {
      assert.equal(type, "submit");
      handler = listener;
    },
  };
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1], {
    document: {
      querySelector: () => form,
      createElement: () => ({ click() {} }),
    },
    FormData: class {
      values() {
        return choices.values();
      }
    },
    URL: {
      createObjectURL(file) {
        download = file;
        return "blob:test";
      },
    },
    setTimeout() {},
    Blob,
  });
  handler({ preventDefault() {} });
  const payload = JSON.parse(await download.text());
  assert.deepEqual(payload, {
    id: a.id,
    version: a.v,
    answers: a.questions.map((q) => q.options[0].id),
  });
  await assert.rejects(importWorksheet({ _id: "other" }, payload), { status: 404 });
  await assert.rejects(importWorksheet(user, { ...payload, answers: ["fake"] }), { status: 422 });
  await importWorksheet(user, payload);
  const done = await owned(a.id, user._id, user);
  assert.equal(done.score.blank, 0);
  assert.ok(done.submitted);
  await importWorksheet(user, payload);
  assert.equal((await owned(a.id, user._id, user)).v, done.v);
  const second = await start(input, user._id, user);
  await saveAnswer(second.id, user._id, user, {
    v: second.v,
    index: 0,
    value: second.questions[0].options[0].id,
  });
  await assert.rejects(importWorksheet(user, { ...payload, id: second.id }), { status: 409 });
});
