import { catalogue, revision } from "../src/lib/admin/catalogue.js";
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { store, databaseName } from "../src/lib/db.js";
import { start, saveAnswer, history, owned, submit } from "../src/lib/learning/attempts.js";
import { marks, check, normalized, project } from "../src/lib/learning/assessment.js";
import {
  reviewQueue,
  complete,
  dayKey,
  stageResult,
  comparable,
} from "../src/lib/learning/progress.js";
import { stageList, safeNext } from "../src/lib/learning/constants.js";
import { getAdminPath } from "../src/lib/admin-path.js";
import { assertTrustedMutation } from "../src/lib/request-security.js";
import {
  requiresSiteAccess,
  isServiceRequest,
  validSiteAuthorization,
} from "../src/lib/preview-access.js";
import { createHash } from "node:crypto";
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore();
});
const guest = "guest:a";
test("normalises only intended text variations and counts blanks", () => {
  const q = { id: "x", type: "gap", accepted: ["hasn’t", "has not"] };
  assert.ok(check(q, "  HASN'T "));
  assert.ok(check(q, "has  not"));
  assert.equal(check(q, "hasn’t."), false);
  assert.equal(normalized("café"), normalized("cafe\u0301"));
  assert.notEqual(normalized("cafe"), normalized("café"));
  assert.ok(check({ ...q, ignorePunctuation: true }, "Has not!"));
  assert.ok(!check({ ...q, caseSensitive: true }, "HAS NOT"));
  assert.deepEqual(marks([q, { id: "a", type: "writing" }], {}), {
    correct: 0,
    incorrect: 0,
    blank: 1,
    total: 1,
    review: 1,
  });
});
test("fixed free pool, hidden solutions, first committed answers and retries", async () => {
  await assert.rejects(start({ mode: "lesson", topic: "g04", stage: "easy" }, guest), {
    status: 403,
  });
  await assert.rejects(start({ mode: "lesson", topic: "g99", stage: "easy" }, guest), {
    status: 404,
  });
  const first = await start({ mode: "lesson", topic: "g25", stage: "easy" }, guest);
  assert.doesNotMatch(JSON.stringify(first), /accepted|feedback|has with finished|objective/);
  const q = first.questions[0],
    value = q.options.find((o) => o.text === "has").id;
  const input = { index: 0, v: 1, request: "one", value, commit: true, hint: true };
  const response = await saveAnswer(first.id, guest, null, input);
  assert.equal(response.corrections[q.id].correct, true);
  assert.ok(response.hints[q.id]);
  assert.equal((await saveAnswer(first.id, guest, null, input)).v, response.v);
  await assert.rejects(saveAnswer(first.id, guest, null, { ...input, request: "two" }), {
    status: 409,
  });
  await saveAnswer(first.id, guest, null, { index: 0, v: response.v, value: "" });
  await assert.rejects(owned(first.id, "other"), { status: 404 });
  await assert.rejects(submit(first.id, "other"), { status: 404 });
  const [a, b] = await Promise.all([submit(first.id, guest), submit(first.id, guest)]);
  assert.equal(a.submitted, b.submitted);
  assert.deepEqual(a.score, { correct: 1, incorrect: 0, blank: 9, total: 10, review: 0 });
  assert.equal(comparable([a]).length, 0);
  assert.equal(
    reviewQueue([a]).length,
    new Set(a.results.filter((r) => r.correct === false).map((r) => r.key)).size,
  );
});
test("all four ten-question stages complete one unique lesson", async () => {
  for (const stage of stageList) {
    const first = await start({ mode: "lesson", topic: "g25", stage }, guest);
    assert.equal(first.deadline, null);
    assert.equal(first.questions.length, 10);
    await submit(first.id, guest);
    assert.equal(stageResult(await history(guest), "g25", stage).done, true);
    assert.equal(stageResult(await history(guest), "g25", stage).latest.total, 10);
  }
  const rows = await history(guest);
  assert.equal(rows.length, 4);
  assert.ok(complete(rows, "g25"));
  assert.equal(
    (await start({ mode: "lesson", topic: "g25", stage: "selfTest" }, guest)).repeat,
    true,
  );
});
test("closed tests omit corrections, timers are enforced by the server", async () => {
  const paper = await start({ mode: "paper", slug: "cambridge-lectura-01", timed: true }, guest);
  const a = await owned(paper.id, guest);
  assert.equal(a.questions.length, 32);
  assert.ok(paper.deadline);
  assert.deepEqual(project(a).hints, {});
  const row = await store().save("attempts", { ...a, deadline: Date.now() - 10 }, a.v);
  const late = await saveAnswer(paper.id, guest, null, {
    index: 0,
    v: row.v,
    value: a.questions[0].answer,
  });
  assert.ok(late.submitted);
  const result = await owned(paper.id, guest);
  assert.equal(result.score.blank, 30);
  assert.equal(result.score.review, 2);
  assert.equal(result.submitted, row.deadline);
});
test("personalised practice excludes Plus and final-test questions", async () => {
  const sample = await start({ mode: "diagnostic", timed: true }, guest);
  await submit(sample.id, guest);
  const set = await start({ mode: "quick" }, guest);
  assert.equal(set.questions.length, 7);
  for (const q of set.questions) {
    assert.equal((await catalogue()).items[q.topicId].live.access, "free");
    const pack = await revision((await catalogue()).items[q.topicId].live.hash);
    const original = pack.questions.find((item) => item.id === q.id);
    assert.ok(original && original.stage !== "selfTest");
  }
  assert.equal(sample.deadline, null);
});
test("timezone and local redirects", () => {
  assert.equal(dayKey(Date.parse("2026-04-01T22:30:00Z")), "2026-04-02");
  assert.equal(dayKey(Date.parse("2026-04-01T22:30:00Z"), "Atlantic/Canary"), "2026-04-01");
  assert.equal(safeNext("//external.example"), "/mi-cuenta");
  assert.equal(safeNext("/mi-cuenta/perfil"), "/mi-cuenta/perfil");
  assert.equal(databaseName({}), "cambridge");
  assert.throws(() => databaseName({ POLITEST_DATABASE: "other" }));
  assert.throws(() => getAdminPath("gramatica"));
  assert.throws(() =>
    assertTrustedMutation(
      new Request("http://a.com", { headers: { origin: "http://b.com", host: "a.com" } }),
    ),
  );
});
test("staging access and signed service exclusions", async () => {
  assert.ok(requiresSiteAccess({ VERCEL_ENV: "preview" }));
  assert.ok(!requiresSiteAccess({ VERCEL_ENV: "production" }));
  assert.ok(
    isServiceRequest({
      method: "POST",
      nextUrl: { pathname: "/api/stripe/webhook" },
      headers: new Headers({ "stripe-signature": "signature" }),
    }),
  );
  const cred = "team:example",
    digest = createHash("sha256").update(cred).digest("hex");
  assert.ok(await validSiteAuthorization("Basic " + btoa(cred), digest));
  assert.ok(!(await validSiteAuthorization("Basic " + btoa(cred + "x"), digest)));
});

test("old five-question checkpoints complete once using their original revision", async () => {
  const input = { mode: "lesson", topic: "g25", stage: "easy" };
  const first = await start(input, guest);
  const row = await owned(first.id, guest);
  row.questions = row.questions.slice(0, 5);
  row.issued = row.questions.map((q) => q.id);
  await store().save("attempts", row, row.v);
  await submit(first.id, guest);
  assert.equal(stageResult(await history(guest), "g25", "easy").done, false);
  const second = await start({ ...input, previous: first.id }, guest);
  assert.equal(second.questions.length, 5);
  assert.ok(!second.questions.some((q) => row.issued.includes(q.id)));
  await submit(second.id, guest);
  assert.equal(stageResult(await history(guest), "g25", "easy").latest.total, 10);
  assert.equal((await start({ ...input, previous: first.id }, guest)).id, second.id);
});
