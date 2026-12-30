import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testData } from "./fixtures.js";
import { testStore } from "./adapter.js";
function baseline() {
  const data = testData();
  return {
    doc: { items: data.items },
    byHash: new Map(data.revisions.map((r) => [r._id, r.pack])),
  };
}
import { validateQuestion } from "../src/lib/admin/validation.js";
import {
  practiceRound,
  difficulties,
  roundCount,
  practiceSentence,
} from "../src/lib/learning/practice-bank.js";
import {
  formats,
  insertTile,
  validSelection,
  answered,
  tilesFor,
} from "../src/lib/learning/exercises.js";
import { studyWeek } from "../src/lib/learning/week.js";
import {
  initialTimer,
  restoreTimer,
  setMinutes,
  remaining,
  time,
} from "../src/lib/learning/timer.js";
import { resumeAttempt, nextTask } from "../src/lib/learning/plan.js";
import { sameEnglish, translationHint } from "../src/lib/learning/english.js";
import { start, owned, submit, saveAnswer } from "../src/lib/learning/attempts.js";
import {
  project,
  marks,
  check,
  correction,
  publicQuestion,
} from "../src/lib/learning/assessment.js";
import { filterTopics, normalizeQuery } from "../src/lib/learning/topic-filter.js";
const owner = "guest:practice-tests";
beforeEach(() => {
  globalThis.__politestTestAdapter = testStore();
});
test("contractions, punctuation, alternatives, tense and negation", () => {
  for (const [a, b] of [
    ["I’m ready!", "I am ready"],
    ["I  ' m   ready .", "I am ready"],
    ["I'M NOT", "I am not"],
    ["He's just arrived", "He has just arrived."],
    ["she's a teacher", "She is a teacher."],
    ["I've never been there", "I have never been there"],
    ["They're here", "They are here."],
    ["You aren't here", "You're not here"],
    ["I can't go", "I cannot go."],
    ["He won’t come", "He will not come"],
    ["I'd like tea", "I would like tea"],
    ["we'll be there", "we will be there"],
    ["She hasn't left", "She has not left"],
  ]) {
    assert.ok(sameEnglish(a, b), a);
    assert.ok(sameEnglish(b, a), b);
  }
  for (const [a, b] of [
    ["I'm ready", "I am not ready"],
    ["we're", "were"],
    ["she's a bike", "she has a bike"],
    ["she is gone", "she has gone"],
    ["it's", "its"],
    ["they left", "they leave"],
    ["he plays", "he play"],
    ["we saw him", "we saw her"],
    ["we can't", "we can"],
    ["we arrived at 7", "we arrived at 9"],
    ["I have money", "I had money"],
    ["", "."],
    ["it is Ana's", "it is Ana"],
  ])
    assert.ok(!sameEnglish(a, b), a);
  const q = {
    type: "translation",
    accepted: ["I am in the supermarket", "I am at the supermarket"],
  };
  assert.ok(check(q, "i’m at the supermarket!"));
  assert.equal(check(q, "I is at the supermarket"), false);
  assert.match(translationHint("I am not ready", ["I am ready"]), /negación/);
  assert.match(translationHint("Im ready", ["I am ready"]), /apóstrofo/);
});
test("partial answers remain drafts, invalid indices and multi-word repairs", () => {
  const q = {
    id: "test",
    type: "arrange",
    tiles: ["am", "are", "here", "I"],
    slots: 3,
    accepted: ["I am here"],
  };
  assert.deepEqual(insertTile([0, 2], 3, 0, 3), [3, 0, 2]);
  assert.deepEqual(insertTile([0, 3, 2], 3, 0, 3), [3, 0, 2]);
  assert.deepEqual(insertTile([0, 3, 2], 2, null, 3), [0, 3]);
  for (const v of ["0,0,2", "3,1,2,0", "5,0,2"]) assert.ok(!validSelection(q, v));
  assert.ok(validSelection(q, "3,0"));
  assert.ok(!answered(q, "3,0"));
  assert.ok(check(q, "3,0,2"));
  assert.ok(!check(q, "3,1,2"));
  assert.equal(marks([q], { test: "3,0" }).blank, 1);
  const repair = {
    prompt: "Have ever you visited London?",
    replacements: ["you ever", "he ever"],
    type: "correction",
    accepted: ["Have you ever visited London?"],
  };
  assert.ok(check(repair, "1:2:you ever"));
  assert.ok(!check(repair, "1:2:you never"));
  assert.ok(!validSelection(repair, "0:91:yes"));
  assert.ok(!answered(repair, "1:1:"));
  const match = {
    type: "pairs",
    left: ["sí", "no"],
    right: ["no", "yes"],
    pairs: [
      { es: "sí", en: "yes" },
      { es: "no", en: "no" },
    ],
  };
  assert.ok(!validSelection(match, "00"));
  assert.ok(!validSelection(match, "90"));
  assert.equal(correction(match, "1-").pairs[1].given, "");
  assert.ok(check(match, "10"));
  assert.equal(correction(match, "01").pairs[0].correct, false);
});
function solve(q, pack) {
  if (q.type === "pairs") {
    q.left = q.pairs.map((p) => p.es);
    q.right = q.pairs.map((p) => p.en).reverse();
    return q.left.map((v, i) => q.left.length - 1 - i).join("");
  }
  if (q.type === "sort") {
    q.labels = q.groups.map((g) => g.label);
    q.cards = q.groups.flatMap((g) => g.items);
    return q.groups.map((g, i) => String(i).repeat(g.items.length)).join("");
  }
  if (q.type === "dialogue" || q.type === "arrange") {
    const parts = q.turns || tilesFor(q.accepted[0]);
    q.tiles = [...q.decoys, ...parts];
    q.slots = parts.length;
    assert.ok(!check(q, parts.map((_, i) => i).join(",")), q.id + " decoy");
    return parts.map((s, i) => i + q.decoys.length).join(",");
  }
  if (q.type === "correction") {
    const pattern = pack.patterns[Number(q.id.split("-").at(-2))];
    const source = tilesFor(q.prompt),
      length = pattern.forms[1].split(" ").length;
    for (let i = 0; i < source.length; i++) {
      const a = i + ":" + (i + length - 1) + ":" + pattern.forms[0];
      if (check(q, a)) return a;
    }
    assert.fail(q.id + " " + q.prompt + " " + q.accepted[0]);
  }
  return q.answer || q.accepted[0];
}
test("both preference constructions work in free translation without changing fixed exercises", () => {
  const data = baseline();
  const pack = structuredClone(data.byHash.get(data.doc.items.g01.live.hash));
  const pattern = pack.patterns[0];
  delete pattern.variants;
  delete pattern.alternatives;
  pattern.es = "Los alumnos preferirían @.";
  pattern.terms = Array(10).fill(["salir", "leave"]);
  const round = (type) => practiceRound(pack, type, "easy", 0, testData().fields)[0];
  for (const target of ["rather", "prefer"]) {
    pattern.frame = target === "prefer" ? "The pupils would ___ to @." : "The pupils would ___ @.";
    pattern.forms = [target, "wanted", "like"];
    const question = round("translation");
    assert.ok(check(question, "The pupils would rather leave."));
    assert.ok(check(question, "The pupils would prefer to leave."));
    assert.ok(!check(question, "The pupils would rather to leave."));
    assert.deepEqual(round("gap").accepted, [target]);
    assert.equal(round("arrange").accepted.length, 1);
  }
});

test("all generated topic banks, every level and every playable answer key", () => {
  const en = new Set(),
    es = new Map(),
    ids = new Set();
  const data = baseline();
  const lessons = Object.values(data.doc.items).filter(
    (i) => i.live?.kind === "lesson" && data.byHash.get(i.live.hash).patterns,
  );
  assert.equal(lessons.length, process.env.POLITEST_TEST_SNAPSHOT ? 204 : 60);
  const freeLessons = lessons.filter((i) => i.live.access === "free");
  // Editorial snapshots can change the free selection without changing the exercise bank.
  if (process.env.POLITEST_TEST_SNAPSHOT) {
    assert.ok(freeLessons.length > 0 && freeLessons.length < lessons.length);
  } else {
    assert.equal(freeLessons.length, 24);
  }
  for (const item of lessons) {
    const pack = data.byHash.get(item.live.hash);
    assert.equal(item.live.access, pack.topic.access);
    for (const type of Object.keys(formats)) {
      const used = new Set();
      for (const stage of difficulties)
        for (let round = 0; round < roundCount(stage); round++) {
          const qs = practiceRound(pack, type, stage, round, testData().fields);
          assert.equal(qs.length, 10);
          const patterns = new Set();
          for (const [n, q] of qs.entries()) {
            const cards =
              q.pairs?.length ||
              q.cards?.length ||
              (q.groups ? q.groups.flatMap((g) => g.items).length : q.turns ? q.decoys.length : 1);
            for (let i = 0; i < cards; i++) {
              const r = practiceSentence(
                pack,
                type,
                round * 3 + difficulties.indexOf(stage),
                n + i,
                i,
              );
              const clean = (line) =>
                line
                  .toLowerCase()
                  .replace(/[.?!,‘’']/gu, "")
                  .trim();
              const source = clean(r.es);
              const translation = clean(r.en);
              assert.doesNotMatch(source + translation, /___|@/);
              assert.ok(!en.has(translation), q.id + " duplicate English sentence");
              en.add(translation);
              const prior = es.get(source);
              if (prior) {
                // Only the paired preference lessons share a Spanish sentence.
                assert.notEqual(prior.topic, item.live.id);
                assert.match(source, / preferirían /);
                assert.equal(
                  prior.translation.replace(" would rather ", " would prefer to "),
                  translation.replace(" would rather ", " would prefer to "),
                  q.id,
                );
              }
              es.set(source, { topic: item.live.id, translation });
            }

            assert.equal(q.stage, stage);
            validateQuestion(q, q.id, pack.topic);
            ids.add(q.id);
            patterns.add(q.id.split("-").at(-2));
            const sig = JSON.stringify(q.pairs || q.groups || q.turns || q.prompt);
            assert.ok(!used.has(sig), q.id + " duplicate " + sig);
            used.add(sig);
            const a = solve(q, pack);
            assert.ok(check(q, a), q.id + " " + a);
            assert.doesNotMatch(
              JSON.stringify(publicQuestion(q)),
              /"(answers?|feedback|accepted|decoys|pairs|groups|turns)":/,
            );
          }
          assert.equal(patterns.size, 10);
        }
    }
  }
  assert.equal(en.size, lessons.length * 1570);
  if (!process.env.POLITEST_TEST_SNAPSHOT) assert.equal(es.size, en.size);
  assert.equal(ids.size, lessons.length * 800);
});

test("fresh sets, opt-in review, access and feedback timing", async () => {
  const input = {
    topic: "g01",
    format: "arrange",
    mode: "focus",
    stage: "medium",
    feedback: "end",
  };
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const a = await start(input, owner);
    assert.equal(a.practice, false);
    for (const q of a.questions) {
      assert.ok(!seen.has(q.prompt));
      seen.add(q.prompt);
    }
    const b = await saveAnswer(a.id, owner, null, {
      index: 0,
      value: "0",
      v: a.v,
      commit: true,
      hint: true,
    });
    assert.deepEqual(b.corrections, {});
    assert.deepEqual(b.hints, {});
    assert.equal(project(await owned(a.id, owner)).answers[a.questions[0].id], "0");
    assert.equal((await submit(a.id, owner)).score.blank, 10);
  }
  await assert.rejects(start(input, owner), { status: 409 });
  assert.ok((await start({ ...input, replay: true }, owner)).repeat);
  await assert.rejects(start({ ...input, stage: "selfTest" }, owner), { status: 404 });
  await assert.rejects(start({ ...input, topic: "g04" }, owner), { status: 403 });
  const granted = await start(
    { ...input, topic: "g04", stage: "hard", format: "pairs" },
    "student",
    { role: "student", active: true, tierOverride: "plus" },
  );
  assert.equal(granted.questions[0].left.length, 5);
  const p = await start(
    { ...input, stage: "easy", format: "translation", feedback: "immediate" },
    owner,
  );
  const stored = await owned(p.id, owner);
  const c = await saveAnswer(p.id, owner, null, {
    index: 0,
    v: p.v,
    value: stored.questions[0].accepted[0],
    commit: true,
  });
  assert.ok(c.corrections[p.questions[0].id].correct);
  const row = await submit(p.id, owner);
  assert.match(
    nextTask(
      [row],
      [{ access: "free", id: "g01", title: { en: "Be" }, slug: "be" }],
      null,
      testData().fields,
    ).href,
    /nivel=medium/,
  );
});
test("custom study and break timers survive navigation and stop at zero", () => {
  let t = setMinutes(initialTimer, 60);
  assert.equal(time(t), "1:00:00");
  assert.equal(time(restoreTimer({ ...t, until: 3600000 }, 1500)), "59:59");
  assert.equal(remaining({ ...t, until: 1000 }, 1500), 0);
  const pause = restoreTimer({ ...t, left: 2700 });
  assert.equal(time(pause), "45:00");
  t = setMinutes(t, 11, "rest");
  assert.equal(t.study, 60);
  assert.equal(time(t), "11:00");
  assert.equal(time(setMinutes(t, 0)), "11:00");
  assert.equal(time(setMinutes(t, 90, "study")), "1:30:00");
  assert.deepEqual(restoreTimer({ minutes: -1 }), initialTimer);
});
test("weekly goal, timezone and last active draft", () => {
  const user = { zone: "Europe/Madrid" };
  const rows = [
    { localDay: "2026-12-13", submitted: 12, results: [], score: {} },
    { localDay: "2026-12-14", submitted: 14, results: [], score: {} },
  ];
  const w = studyWeek(rows, user, Date.parse("2026-12-13T23:30Z"));
  assert.equal(w.streak, 2);
  assert.equal(w.active, 1);
  assert.equal(w.sessions, 1);
  assert.equal(
    resumeAttempt(
      [
        { access: "free", _id: "ok", started: 3, lastActive: 8 },
        { access: "plus", started: 9 },
        { access: "free", started: 4 },
        { access: "free", deadline: 5 },
      ],
      user,
      10,
    )._id,
    "ok",
  );
});

test("topic filters follow the subscription tier even with admin preview access", () => {
  const topics = Object.values(baseline().doc.items)
    .filter((a) => a.live?.kind === "lesson")
    .map((a) => ({ ...a.live, locked: false }));
  const select = (q, only, plus = false) =>
    filterTopics(topics, { only, text: normalizeQuery(q) }, plus);
  assert.equal(select("", false).length, topics.length);
  assert.equal(select("", true).length, topics.filter((t) => t.access === "free").length);
  assert.ok(select("", true).every((t) => t.access === "free"));
  assert.equal(select("", true, true).length, topics.filter((t) => t.access === "plus").length);
  const possessive = select("possessive", false);
  assert.ok(possessive.some((t) => t.id === "g04" && t.access === "plus"));
  assert.deepEqual(
    select("possessive", true),
    possessive.filter((t) => t.access === "free"),
  );
  assert.ok(select("possessive", true, true).some((t) => t.id === "g04"));
  assert.ok(select(" PRESENT PERFECT  ", true).some((t) => t.id === "g25"));
  assert.equal(normalizeQuery("Pronómbres"), "pronombres");
});

test("the old testing flag, staff role and client plan cannot unlock Plus lessons", async () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    POLITEST_OPEN_PRACTICE: process.env.POLITEST_OPEN_PRACTICE,
    POLITEST_LIVE: process.env.POLITEST_LIVE,
  };
  const free = { role: "student", active: true };
  const teacher = { role: "admin", active: true };
  try {
    process.env.NODE_ENV = "development";
    process.env.POLITEST_OPEN_PRACTICE = "1";
    process.env.POLITEST_LIVE = "no";
    for (const current of [undefined, free, teacher]) {
      for (const mode of ["lesson", "focus", "mixed", "quick", "retry"]) {
        const input = {
          mode,
          topic: "g05",
          format: "arrange",
          stage: "easy",
          tierOverride: "plus",
          access: "free",
        };
        await assert.rejects(start(input, owner, current), { status: 403 });
      }
      const granted = await start({ mode: "lesson", topic: "g01", stage: "easy" }, owner, current);
      assert.equal(granted.questions.length, 10);
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a removed Plus grant locks drafts and closed attempts do not return premium questions", async () => {
  const free = { role: "student", active: true };
  const granted = { ...free, tierOverride: "plus" };
  const a = await start(
    { mode: "focus", topic: "g05", stage: "easy", format: "arrange" },
    owner,
    granted,
  );
  assert.equal(a.questions.length, 10);
  await assert.rejects(owned(a.id, owner, free), { status: 403 });
  await assert.rejects(saveAnswer(a.id, owner, free, { index: 0, v: a.v }), { status: 403 });
  await assert.rejects(submit(a.id, owner, free, a.v), { status: 403 });
  await submit(a.id, owner, granted, a.v);
  const closed = await owned(a.id, owner, free);
  assert.ok(closed.score);
  assert.deepEqual(project(closed), { id: a.id, submitted: true });
  assert.deepEqual(await saveAnswer(a.id, owner, free, { index: 0, v: a.v }), {
    id: a.id,
    submitted: true,
  });
});

test("word order uses the editor's accepted alternatives and only offers buildable answers", () => {
  const data = baseline();
  const pack = structuredClone(data.byHash.get(data.doc.items.g01.live.hash));
  const pattern = pack.patterns[0];
  delete pattern.variants;
  pattern.frame = "We ___ near @.";
  pattern.forms = ["are", "is", "was"];
  pattern.alternatives = ["We are beside @.", "We are very close to @."];
  const q = practiceRound(pack, "arrange", "easy", 0, testData().fields)[0];
  assert.ok(q.decoys.includes("beside"));
  assert.equal(q.accepted.length, 2);
  const tiles = tilesFor(q.accepted[0]);
  const slots = tiles.length;
  const order = tiles.map((_, i) => i);
  order[2] = slots + q.decoys.indexOf("beside");
  assert.ok(check({ ...q, tiles: [...tiles, ...q.decoys], slots }, order.join(",")));
});
