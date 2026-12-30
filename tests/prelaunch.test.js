import { trialPages } from "../src/lib/launch-content.js";
import test from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { owned, start, submit, history } from "../src/lib/learning/attempts.js";
import { examProgress } from "../src/lib/learning/mocks.js";
import { readPublished } from "../src/lib/admin/catalogue.js";
import { studyPlan } from "../src/lib/learning/study.js";

test("every diagnostic question can be reviewed without opening a paid bank", async () => {
  globalThis.__politestTestAdapter = testStore();
  const owner = "guest:sample";
  const test = await start({ mode: "diagnostic" }, owner);
  const request = { mode: "review", attempt: test.id, question: test.questions[0].id };
  await assert.rejects(start(request, owner), { status: 404 });
  await submit(test.id, owner);
  await assert.rejects(start(request, "guest:other"), { status: 404 });
  await assert.rejects(start({ ...request, question: "missing" }, owner), { status: 404 });
  const data = await readPublished();
  data.settings.studio ||= { due: "Review", practice: "Start" };
  for (const minutes of [5, 15, 30]) {
    const plan = studyPlan(data, { route: "unknown" }, await history(owner), Date.now(), minutes);
    assert.ok(plan.length);
    assert.ok(plan.reduce((sum, row) => sum + row.minutes, 0) <= minutes);
    await start(plan[0].request, owner);
  }
  for (const q of test.questions) {
    const next = await start({ ...request, question: q.id }, owner);
    assert.equal(next.questions.length, 3);
    assert.equal(next.questions[0].id, q.id);
    assert.ok(
      next.questions.every((item) => test.questions.some((source) => source.id === item.id)),
    );
    assert.doesNotMatch(JSON.stringify(next), /"(answer|accepted|feedback|objective)":/);
    assert.equal((await owned(next.id, owner)).access, "free");
  }
  const other = await start({ mode: "quick" }, owner);
  await submit(other.id, owner);
  await assert.rejects(
    start({ ...request, attempt: other.id, question: other.questions[0].id }, owner),
    { status: 404 },
  );
});

test("standalone, repeated and incomplete papers never inflate complete exam counts", () => {
  const profiles = [{ id: "level", parts: [["Reading"], ["Listening"]] }];
  const papers = ["a", "b", "practice"].map((id, component) => ({
    id,
    component,
    routes: ["level"],
    mock: component < 2 ? "one" : null,
  }));
  const data = { profiles, papers };
  const paper = (source, submitted = 1) => ({ mode: "paper", source, submitted });
  const rows = [paper("practice"), paper("a"), paper("a"), paper("b", null)];
  const progress = examProgress(data, rows);
  assert.equal(progress.activities, 1);
  assert.equal(progress.complete.length, 0);
  assert.equal(progress.partial[0].next.id, "b");
  rows.push(paper("b"), paper("b"));
  assert.equal(examProgress(data, rows).complete.length, 1);
  assert.equal(examProgress(data, rows).partial.length, 0);
});

test("launch identifies published trial notices and ignores conditional sandbox messages", () => {
  const settings = {
    general: { notice: "Versión de prueba" },
    classroom: { joinNote: "Las clases están en pruebas." },
    privacidad: { sections: [["Aviso", "Datos pendientes de publicación."]] },
    condiciones: { sections: [["Planes", "Actualmente no admitimos pagos."]] },
    cookies: { sections: [["Versión de prueba", "Texto"]] },
    pricing: { comingSoon: "Próximamente" },
    account: { register: { testMailNotice: "El registro está en pruebas." } },
  };
  assert.deepEqual(trialPages(settings), [
    "general",
    "clases",
    "privacidad",
    "condiciones",
    "cookies",
  ]);
  assert.deepEqual(
    trialPages({ general: { notice: "Pruebas de nivel" }, account: settings.account }),
    [],
  );
});
