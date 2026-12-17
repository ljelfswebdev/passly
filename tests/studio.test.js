import { test } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { rawMarks, marks, publicQuestion, correction } from "../src/lib/learning/assessment.js";
import { freeze } from "../src/lib/learning/attempts.js";
import { validatePaper } from "../src/lib/admin/validation.js";
import { studioLabels } from "../src/lib/learning/studio-labels.js";
import { saveSite, siteDocument } from "../src/lib/admin/site.js";
import { exportContent, restoreContent } from "../src/lib/admin/backup.js";
import { needsPractice } from "../src/lib/classroom/reinforcement.js";
import { coachLabels } from "../src/lib/learning/coach-labels.js";
import { studyPlan, nextSeries } from "../src/lib/learning/study.js";

const transformation = {
  type: "gap",
  id: "demo-1",
  group: "4",
  prompt: "Example WORD",
  accepted: ["word one two", "word one three"],
  weight: 2,
  maxWords: 5,
  credit: ["word one|two", "word one|three"],
  feedback: { es: "Ejemplo", en: "Example" },
};
test("raw marks honour alternative answers, segment boundaries, word count and keyword", () => {
  const q = transformation;
  assert.equal(rawMarks(q, "WORD ONE THREE"), 2);
  assert.equal(rawMarks(q, "word one else"), 1);
  assert.equal(rawMarks(q, "xword one two"), 0);
  assert.equal(rawMarks(q, "word one two three four five six"), 0);
  assert.equal(rawMarks(q, "word"), 0);
  assert.equal(rawMarks(q, ""), 0);
  const score = marks([q, { ...q, id: "demo-2", type: "writing", weight: undefined }], {
    "demo-1": "word one else",
  });
  assert.deepEqual(score, {
    correct: 0,
    incorrect: 1,
    blank: 0,
    total: 1,
    review: 1,
    earned: 1,
    maximum: 2,
  });
});
test("feedback follows shuffled options and is excluded from active questions", () => {
  const q = freeze({
    type: "single",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
    ],
    answer: "a",
    reasons: ["yes", "no"],
    credit: ["private"],
    card: { term: "private" },
    cue: { text: "private" },
    proof: "private",
  });
  assert.equal(correction(q, q.answer).reason, "yes");
  assert.equal(correction(q, q.options.find((o) => o.text === "B").id).reason, "no");
  assert.doesNotMatch(JSON.stringify(publicQuestion(q)), /private|reasons|answer|transcript/);
});
test("invalid marking boundaries and unsupported evidence cannot be published", () => {
  const profiles = [{ id: "sample", parts: [["Demo"]] }];
  const paper = {
    schemaVersion: 1,
    kind: "paper",
    id: "demo",
    slug: "demo",
    route: "sample",
    title: "Demo",
    description: "Demo",
    access: "free",
    component: 0,
    minutes: 10,
  };
  const check = (q) =>
    validatePaper({ ...paper, questions: [{ ...transformation, ...q }] }, profiles);
  check({});
  for (const override of [
    { credit: ["something|different"] },
    { cue: { from: -1, to: 3, text: "demo" } },
    { proof: "wrong" },
    { maxWords: 8 },
    { weight: 3 },
  ])
    assert.throws(() => check(override), { status: 422 });
});
test("study plans spend the chosen budget on allowed resources without exposing fresh mocks", () => {
  const c = { due: "due", weak: "weak", fresh: "new" };
  const sample = {
    minutes: 5,
    access: "free",
    training: "conversation",
    routes: ["route"],
    title: "demo",
    hasAudio: true,
  };
  const source = { ...sample, id: "first", slug: "first" };
  const next = { ...sample, id: "second", slug: "second" };
  const papers = [
    source,
    { ...sample, id: "full", mock: "exam" },
    { ...sample, id: "locked", access: "plus" },
    next,
  ];
  assert.equal(nextSeries(source, [source, next]).id, "second");
  const data = { profiles: [{ id: "route" }], papers, lessons: [], settings: { studio: c } };
  const plan = studyPlan(
    data,
    { route: "route" },
    [
      {
        route: "route",
        submitted: 1,
        mode: "paper",
        source: "first",
        score: { incorrect: 1, blank: 0, correct: 0, total: 1 },
        results: [],
      },
    ],
    Date.now(),
    5,
  );
  assert.equal(plan.length, 1);
  assert.equal(plan[0].request.slug, "second");
  assert.equal(plan[0].reason, c.weak);
});
test("class review counts latest completed work once per student", () => {
  const works = [
    { student: "a", task: "t", submitted: 6, wrong: [1] },
    { student: "a", task: "t", submitted: 3, wrong: [0] },
    { student: "b", task: "t", submitted: 1, wrong: [1] },
    { student: "c", task: "t", wrong: [0] },
  ];
  const issues = needsPractice(
    { students: ["a", "b", "c"].map((id) => ({ id })) },
    { tasks: [{ id: "t" }] },
    works,
  );
  assert.equal(issues[0].total, 2);
  assert.deepEqual(issues[0].hardest, [[1, 2]]);
});
test("studio copy survives admin export and restore", async () => {
  globalThis.__politestTestAdapter = testStore({ posts: true });
  const actor = { _id: "test", role: "admin" };
  const studio = Object.fromEntries(
    Object.keys({ ...studioLabels, ...coachLabels }).map((k) => [k, "Label " + k]),
  );
  const { v } = await siteDocument();
  await assert.rejects(
    saveSite(actor, { version: v, changes: { studio: { ...studio, readiness: "<bad>" } } }),
    { status: 422 },
  );
  await saveSite(actor, { version: v, changes: { studio } });
  const content = await exportContent(actor);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(content);
  assert.deepEqual((await siteDocument()).fields.studio, studio);
});
