import test from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { createRoom, roomByCode } from "../src/lib/classroom/rooms.js";
import { manageAssignment, mysteryLibrary, publish } from "../src/lib/classroom/assignments.js";
import { answerWork, startWork, studentWork, summaries } from "../src/lib/classroom/work.js";
import { store } from "../src/lib/db.js";
import { saveSite } from "../src/lib/admin/site.js";
import { validateAdventures } from "../src/lib/admin/adventures.js";
import { restoreContent, exportContent, validateBackup } from "../src/lib/admin/backup.js";
import { readPublished, describe } from "../src/lib/admin/catalogue.js";
import { juniorRoutes, palette } from "../src/lib/learning/juniors.js";
import {
  adventureLabels,
  journey,
  skillHistory,
  weeklyLabels,
  weeklyTeacherLabels,
  caseLabels,
  finaleLabels,
} from "../src/lib/learning/adventures.js";
import { mysteryFor, mysteryWeek, weeklyCase } from "../src/lib/learning/mysteries.js";
import { missionFor, evidence } from "../src/lib/learning/missions.js";
import {
  applyChange,
  project,
  check,
  solution,
  answerText,
} from "../src/lib/learning/assessment.js";
import { freezeRound } from "../src/lib/learning/attempts.js";
import { start, owned, saveAnswer, submit, history } from "../src/lib/learning/attempts.js";

const staff = { role: "admin", _id: "editor" };
const route = juniorRoutes[0];
const teacher = { role: "student", _id: "teacher", active: true, tierOverride: "teacher" };
const task = { mode: "adventure", route, stop: 0 };
const makeTurn = (props) => ({
  kind: "pick",
  target: "skill",
  prompt: "Choose",
  help: "hint",
  visual: "",
  why: "feedback",
  choices: "",
  answer: "example",
  ...props,
});
function fixture() {
  const turns = [
    makeTurn({ kind: "paint", visual: "head", answer: "green", choices: "red|green" }),
    makeTurn({
      kind: "compare",
      visual: "A B C / A D C",
      choices: "1|2|3",
      answer: "2",
      target: "other",
    }),
    makeTurn({ kind: "say", target: "oral" }),
  ];
  const copy = Object.fromEntries(Object.keys(adventureLabels).map((key) => [key, "Copy " + key]));
  copy.colourReview = "test {word}";
  const levels = Object.fromEntries(
    juniorRoutes.map((key) => [
      key,
      [0, 1, 2].map((n) => ({
        title: "Chapter " + n,
        opening: "opening",
        ending: "ending",
        example: "sample",
        home: "home",
        skill: "skill",
        prize: "star",
        turns: turns.map((turn) => ({ ...turn, prompt: turn.prompt + " " + n })),
      })),
    ]),
  );
  return { copy, levels };
}
async function setup() {
  globalThis.__politestTestAdapter = testStore();
  const db = store();
  const catalogue = await db.get("catalogues", "main");
  if (!catalogue.items[route]) {
    const pack = {
      kind: "route",
      schemaVersion: 1,
      id: route,
      level: "Starters",
      title: "Example",
      short: "Test",
      description: "Description",
      condition: "Example",
      url: "https://example.test/",
      parts: [["Part", "Time", "Notes"]],
    };
    const info = describe(pack);
    catalogue.items[route] = { live: info, draft: info, status: "published" };
    await db.save("revisions", { _id: info.hash, key: route, pack });
    await db.save("catalogues", catalogue, catalogue.v);
  }
  await saveSite(staff, { version: 1, changes: { adventures: fixture() } });
}
test("adventures require editorial permissions, validated fields and private export and restore", async () => {
  await setup();
  await assert.rejects(saveSite(teacher, { version: 2, changes: { adventures: fixture() } }), {
    status: 403,
  });
  assert.equal((await readPublished()).settings.adventures, undefined);
  const data = await exportContent(staff);
  assert.deepEqual(data.adventures, fixture());
  data.adventures.levels[route][0].turns[1].answer = "3";
  assert.throws(() => validateBackup(data));
  data.adventures = fixture();
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  assert.deepEqual((await store().get("site", "main")).adventures, data.adventures);
  for (const invalidate of [
    (p) => delete p.copy.again,
    (p) => p.levels[route].pop(),
    (p) => (p.levels[route][0].home = "<script>"),
    (p) => (p.levels[route][0].turns[0].choices = "green|invalid"),
    (p) => (p.levels[route][0].turns[0].answer = "missing"),
    (p) => (p.levels[route][0].turns[2].kind = "unknown"),
  ]) {
    const p = fixture();
    invalidate(p);
    assert.throws(() => validateAdventures(p));
  }
});

function expanded() {
  const pack = fixture();
  const first = pack.levels[route][0];
  for (const scene of ["1", "2", "3"]) {
    pack.levels[route].push({
      ...first,
      title: "New " + scene,
      scene,
      description: "Scene " + scene,
      turns: [
        makeTurn({ kind: "spot", choices: "A|B|C", visual: "15,20 50,50 75,75", answer: "B" }),
        makeTurn({ kind: "spell", answer: "book" }),
        makeTurn({ kind: "word", answer: "yes|yeah", passage: "Context" }),
        makeTurn({ kind: "say", sequence: "1 2 3" }),
      ],
    });
  }
  return pack;
}

test("illustrated chapters keep old progress and round-trip through the CMS", async () => {
  await setup();
  const pack = expanded();
  const old = await start(task, "reader", null);
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  assert.deepEqual((await owned(old.id, "reader", null)).story, old.story);
  const previous = [0, 1, 2].map((n) => ({
    route,
    submitted: 1,
    completed: true,
    source: route + "-adventure-" + n,
  }));
  assert.equal(journey(previous, route, pack.levels[route]).next.stop, 3);
  const data = await exportContent(staff);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  assert.deepEqual((await store().get("site", "main")).adventures, pack);
  const game = await start({ ...task, stop: 5 }, "guest", null);
  const [spot, spell, gap, oral] = game.questions;
  assert.equal(game.story.scene, "3");
  assert.equal(spot.answer, undefined);
  assert.equal(spot.play.help, undefined);
  assert.equal(spell.accepted, undefined);
  assert.equal(gap.accepted, undefined);
  assert.equal(gap.passage, "Context");
  assert.deepEqual(
    oral.play.frames.map((f) => f.scene),
    ["1", "2", "3"],
  );
  const pin = spot.play.pins[1];
  assert.deepEqual(pin, { x: 50, y: 50, text: "B" });
  const value = spot.options.find((o) => o.text === pin.text).id;
  const marked = await saveAnswer(game.id, "guest", null, {
    index: 0,
    v: game.v,
    value,
    commit: true,
  });
  assert.equal(marked.corrections[spot.id].correct, true);
});

test("shuffled duplicate letters need separate tiles and gaps allow approved alternatives", () => {
  const game = missionFor(expanded(), route, 3, [], "2026-01-01");
  const [, spell, word] = freezeRound(game.questions);
  const tiles = [...spell.tiles];
  const selection = [..."book"]
    .map((letter) => {
      const i = tiles.indexOf(letter);
      tiles[i] = null;
      return i;
    })
    .join(",");
  assert.equal(check(spell, selection), true);
  assert.equal(solution(spell), "book");
  assert.equal(answerText(spell, selection), "book");
  assert.equal(check(spell, "0,1,1,3"), false);
  assert.equal(check(word, " YEAH! "), true);
  assert.equal(check(word, "never"), false);
});

test("an illustrated chapter needs an accessible scene, usable pins and valid story frames", () => {
  for (const breakChapter of [
    (c) => delete c.description,
    (c) => (c.scene = "14"),
    (c) => (c.turns[0].visual = "10,20 10,21 75,65"),
    (c) => (c.turns[0].visual = "10,20 70,30"),
    (c) => (c.turns[1].answer = "two words"),
    (c) => (c.turns[2].answer = ""),
    (c) => (c.turns[3].sequence = "1 2 9"),
  ]) {
    const pack = expanded();
    breakChapter(pack.levels[route][3]);
    assert.throws(() => validateAdventures(pack));
  }
});

test("a souvenir and a pending spoken response survive a single save", async () => {
  await setup();
  const owner = "guest";
  const play = await start(task, owner, null);
  const spoken = play.questions[2];
  const saved = await saveAnswer(play.id, owner, null, {
    v: play.v,
    index: 2,
    value: "spoken",
    souvenir: "🏅",
  });
  const resumed = project(await owned(play.id, owner, null));
  assert.equal(resumed.index, 2);
  assert.equal(resumed.answers[spoken.id], "spoken");
  assert.equal(resumed.souvenir, "🏅");
  const checked = await saveAnswer(play.id, owner, null, { index: 2, v: saved.v, commit: true });
  assert.equal(checked.corrections[spoken.id].answer, "example");
});

test("a writing goal survives export and restore and keeps short drafts editable", async () => {
  await setup();
  const pack = fixture();
  const writing = makeTurn({ kind: "write", minimum: "3", answer: "A short example." });
  pack.levels[route][0].turns[2] = writing;
  for (const minimum of ["0", "-1", "4", "2.5", "abc"]) {
    const invalid = structuredClone(pack);
    invalid.levels[route][0].turns[2].minimum = minimum;
    assert.throws(() => validateAdventures(invalid));
  }
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  const data = await exportContent(staff);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(data);
  assert.deepEqual((await store().get("site", "main")).adventures, pack);
  const owner = "writer";
  const play = await start(task, owner, null);
  const item = play.questions[2];
  assert.equal(item.minimum, 3);
  const short = await saveAnswer(play.id, owner, null, {
    index: 2,
    v: play.v,
    value: "It's short ...",
    souvenir: "🌟",
    commit: true,
  });
  assert.equal(short.answers[item.id], "It's short ...");
  assert.equal(short.corrections[item.id], undefined);
  const finished = await saveAnswer(play.id, owner, null, {
    index: 2,
    v: short.v,
    value: "It's long enough!",
    commit: true,
  });
  assert.equal(finished.corrections[item.id].answer, writing.answer);
});

test("server checks repairs independently, resumes artwork and protects the first score", async () => {
  await setup();
  const owner = "child";
  const play = await start(task, owner, null);
  const [q, compare, oral] = play.questions;
  assert.equal(q.answer, undefined);
  assert.equal(oral.model, undefined);
  assert.equal(play.team, false);
  assert.deepEqual(play.corrections, {});
  const red = q.options.find((o) => o.text === "red").id;
  const green = q.options.find((o) => o.text === "green").id;
  const patch = (state, params) =>
    saveAnswer(play.id, owner, null, { index: 0, v: state.v, ...params });
  await assert.rejects(patch(play, { repair: green }));
  const wrong = await patch(play, { value: red, commit: true });
  assert.equal(wrong.corrections[q.id].correct, false);
  await assert.rejects(patch(wrong, { repair: "invalid" }));
  const again = await patch(wrong, { repair: red });
  assert.equal(again.fixed[q.id], false);
  const fixed = await patch(again, { repair: green });
  assert.equal(fixed.answers[q.id], red);
  assert.equal(fixed.fixed[q.id], true);
  assert.deepEqual(project(await owned(play.id, owner, null)).repairs, fixed.repairs);
  const compared = await patch(fixed, {
    index: 1,
    value: compare.options.find((o) => o.text === "2").id,
    commit: true,
  });
  const said = await patch(compared, { index: 2, value: "spoken", commit: true });
  assert.equal(said.corrections[oral.id].answer, "example");
  const result = await submit(play.id, owner, null, said.v);
  assert.equal(result.score.correct, 1);
  assert.equal(result.score.incorrect, 1);
  assert.equal(result.score.review, 1);
  assert.equal(result.picture.head, palette.green);
  const log = await history(owner);
  const stats = skillHistory(log, route);
  assert.equal(stats.repaired, 1);
  assert.equal(stats.spoken, 1);
  assert.equal(stats.due.length, 1);
  assert.equal(journey(log, route, fixture().levels[route]).next.stop, 1);
  const retry = { mode: "rehearsal", attempt: play.id };
  await assert.rejects(start(retry, "other", null));
  const practice = await start(retry, owner, null);
  assert.deepEqual(
    practice.questions.map((q) => q.id),
    [q.id],
  );
  assert.equal(practice.questions[0].answer, undefined);
  assert.equal(practice.repairs[q.id], undefined);
  for (const override of [
    { timed: true },
    { casual: false },
    { practice: false },
    { assignment: "class" },
  ]) {
    assert.throws(() => applyChange({ ...result, ...override }, { index: 0, repair: green }));
  }
});

test("a different unassisted question on a later day demonstrates recall", () => {
  const pack = fixture();
  const id = missionFor(pack, route, 0, [], "2026-01-01").questions[0].id;
  const prior = {
    _id: "first",
    localDay: "2026-01-01",
    submitted: 1,
    casual: true,
    route,
    results: [{ id, skill: "skill", correct: false }],
  };
  const review = missionFor(pack, route, 1, [prior], "2026-01-02").questions[0];
  assert.equal(review.play.recall, true);
  assert.notEqual(review.id, id);
  assert.equal(missionFor(pack, route, 1, [prior], "2026-01-01").questions.length, 3);
  const next = {
    ...prior,
    localDay: "2026-01-02",
    submitted: 2,
    results: [{ id: review.id, skill: "skill", correct: true }],
  };
  for (const override of [
    { localDay: prior.localDay },
    { team: true },
    { rehearsal: true },
    { results: [{ id, skill: "skill", correct: true }] },
  ]) {
    assert.equal(skillHistory([prior, { ...next, ...override }], route).due.length, 1);
  }
  assert.equal(skillHistory([prior, next], route).independent[0].recalled, true);
});

test("shared play requires Teacher, stays off personal history and does not share submissions", async () => {
  await setup();
  await assert.rejects(start({ ...task, team: true }, "guest", null), { status: 403 });
  await assert.rejects(start({ ...task, stop: 12 }, "guest", null));
  const round = await start({ ...task, team: true }, teacher._id, teacher);
  assert.equal(round.team, true);
  await assert.rejects(owned(round.id, "guest", null));
  await assert.rejects(owned(round.id, teacher._id, null));
  await submit(round.id, teacher._id, teacher, round.v);
  assert.deepEqual(await history(teacher._id), []);
  await assert.rejects(start({ mode: "rehearsal", attempt: round.id }, teacher._id, teacher));
});

test("free game misses return in a new context and rehearsals do not remove a due skill", () => {
  const pack = fixture();
  pack.copy.colourReview = "Test {word}";
  for (const [practiceKind, skill] of [
    ["hunt", "dog"],
    ["picture", "car"],
    ["paint", "yellow"],
  ]) {
    const miss = { id: "prior", correct: false, skill, practiceKind, label: "test" };
    const prior = {
      _id: "previous",
      localDay: "2026-01-01",
      submitted: 1,
      casual: true,
      route,
      results: [miss],
    };
    const recent = {
      ...prior,
      submitted: 2,
      rehearsal: true,
      results: [{ ...miss, correct: true, helped: true }],
    };
    const [item] = missionFor(pack, route, 1, [prior, recent], "2026-01-03").questions;
    assert.equal(item.play.recall, true);
    assert.equal(item.skill, skill);
    if (practiceKind === "paint") {
      assert.equal(item.answer, "yellow");
      assert.equal(item.play.part, "spots");
    } else {
      assert.equal(item.type, "arrange");
      assert.equal(item.accepted[0], skill.split("").join(" "));
    }
    assert.equal(missionFor(pack, route, 1, [prior], "2026-01-03", true).questions.length, 3);
  }
});

test("a new edition leaves in-progress games intact and the chosen souvenir belongs to its owner", async () => {
  await setup();
  const play = await start(task, "guest", null);
  const pack = fixture();
  pack.levels[route][0].turns[0].prompt = "Edited";
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  assert.equal((await owned(play.id, "guest", null)).questions[0].prompt, play.questions[0].prompt);
  assert.equal((await start(task, "other", null)).questions[0].prompt, "Edited");
  const last = play.questions.length - 1;
  const save = (index, souvenir) =>
    saveAnswer(play.id, "guest", null, { index, souvenir, v: play.v });
  await assert.rejects(save(last, "<test>"));
  await assert.rejects(save(0, "🏅"));
  assert.equal((await save(last, "🏅")).souvenir, "🏅");
  assert.equal((await owned(play.id, "guest", null)).souvenir, "🏅");
  assert.equal(journey(await history("guest"), route, pack.levels[route]).draft._id, play.id);
  assert.equal(
    journey(await history("other"), route, pack.levels[route]).stops[0].saved,
    undefined,
  );
});

function detectivePack() {
  const labels = Object.fromEntries(Object.keys(weeklyLabels).map((k) => [k, "test " + k]));
  const cases = Object.fromEntries(
    juniorRoutes.map((level) => [
      level,
      [0, 1].map((n) => ({
        ...Object.fromEntries(Object.keys(caseLabels).map((k) => [k, "test " + k])),
        title: level + " " + n,
        choices: "first|second|last",
        answer: "second",
        target: "skill",
      })),
    ]),
  );
  const teacher = Object.fromEntries(Object.keys(weeklyTeacherLabels).map((k) => [k, "test " + k]));
  return { ...fixture(), weekly: { labels, cases, teacher } };
}

function alternativePuzzles() {
  return ["first", "last"].map((answer) => ({
    ...Object.fromEntries(
      Object.keys(finaleLabels).map((key) => [key, "variant " + answer + " " + key]),
    ),
    choices: "first|second|last",
    answer,
  }));
}

test("weekly mysteries validate editorial content, support old backups and restore all levels", async () => {
  await setup();
  assert.equal(validateAdventures(fixture()).weekly, undefined);
  const pack = detectivePack();
  pack.weekly.practice = Object.fromEntries(
    juniorRoutes.map((level) => [level, [makeTurn({ kind: "word", answer: "book" })]]),
  );
  assert.deepEqual(validateAdventures(pack), pack);
  const entry = pack.weekly.cases[route][0];
  entry.alternatives = alternativePuzzles();
  for (const invalid of [
    { answer: "second" },
    { answer: "⭐ SECOND", choices: "first|⭐ SECOND|last" },
    { prompt: entry.prompt },
    { second: entry.third },
    { first: entry.alternatives[1].third },
    { ending: "" },
    { choices: "first|FIRST|last" },
  ]) {
    const copy = structuredClone(pack);
    Object.assign(copy.weekly.cases[route][0].alternatives[0], invalid);
    assert.throws(() => validateAdventures(copy));
  }
  const invalidTeacher = structuredClone(pack);
  invalidTeacher.weekly.teacher.helpEn = "";
  assert.throws(() => validateAdventures(invalidTeacher));
  const unmatched = structuredClone(pack);
  unmatched.weekly.practice[route][0].target = "not a target";
  assert.throws(() => validateAdventures(unmatched));
  for (const invalid of [
    { answer: "unknown" },
    { choices: "first|second|second" },
    { first: "hidden\nclue" },
    { third: "test second" },
    { help: "" },
  ]) {
    const broken = structuredClone(pack);
    Object.assign(broken.weekly.cases[route][0], invalid);
    assert.throws(() => validateAdventures(broken));
  }
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  assert.equal((await readPublished()).settings.adventures, undefined);
  const exported = await exportContent(staff);
  globalThis.__politestTestAdapter = testStore({ empty: true });
  await restoreContent(exported);
  assert.deepEqual((await store().get("site", "main")).adventures, pack);
});

test("a second miss in a mystery keeps the quick-game word due in a different exercise", () => {
  const pack = detectivePack();
  const now = Date.parse("2026-01-08");
  for (const [practiceKind, skill] of [
    ["hunt", "book"],
    ["paint", "green"],
    ["picture", "boat"],
  ]) {
    const past = [
      {
        route,
        casual: true,
        submitted: 1,
        localDay: "2026-01-01",
        results: [{ id: "initial", practiceKind, skill, correct: false }],
      },
    ];
    const play = () => mysteryFor(pack, route, past, now).questions[0];
    const first = play();
    const retry = {
      route,
      mode: "mystery",
      casual: true,
      submitted: 2,
      localDay: "2026-01-02",
      answers: { [first.id]: "wrong" },
      assisted: {},
    };
    const result = { id: first.id, correct: false, ...evidence(retry, first) };
    assert.equal(result.practiceKind, practiceKind);
    // Simulate a review made before the practice kind was retained.
    delete result.practiceKind;
    past.push({ ...retry, results: [result] });
    const second = play();
    assert.equal(second.skill, skill);
    assert.equal(second.type, "gap");
    assert.notEqual(second.id, first.id);
    assert.equal(check(second, skill), true);
    past.push({
      ...retry,
      submitted: 3,
      localDay: "2026-01-03",
      results: [{ id: second.id, skill, correct: true }],
    });
    assert.equal(skillHistory(past, route).due.length, 0);
  }
});

test("Monday follows the account calendar across DST and the year boundary", () => {
  const pack = detectivePack();
  const sunday = Date.parse("2026-03-29T21:59:59Z");
  const monday = sunday + 1000;
  assert.equal(mysteryWeek(sunday).week, "2026-03-23");
  assert.equal(mysteryWeek(monday).week, "2026-03-30");
  assert.equal(mysteryWeek(monday, "Europe/London").week, "2026-03-23");
  assert.equal(mysteryWeek(Date.parse("2026-12-31T23:30Z")).next, "2027-01-04");
  assert.notEqual(weeklyCase(pack, route, sunday).index, weeklyCase(pack, route, monday).index);
  assert.equal(weeklyCase(fixture(), route, monday), null);
  assert.throws(() => mysteryFor(pack, "unknown", [], monday));
});

test("the weekly deck targets recent difficulties, varies examples and isolates personal evidence", () => {
  const pack = detectivePack();
  const now = Date.parse("2026-07-09");
  const play = (rows) => mysteryFor(pack, route, rows, now);
  const first = play([]);
  assert.equal(new Set(first.questions.slice(0, 3).map((q) => q.id)).size, 3);
  assert.deepEqual(first.story.focus, []);
  const id = route + "-adventure-0-1";
  const mistake = { id, skill: "other", correct: false, repaired: true };
  const row = { route, casual: true, submitted: 1, localDay: "2026-07-07", results: [mistake] };
  const assisted = {
    ...row,
    submitted: 2,
    results: [{ id: "initial", skill: "skill", correct: true, helped: true }],
  };
  const learner = play([row, assisted]);
  assert.equal(learner.questions[0].skill, "skill");
  assert.deepEqual(learner.story.focus, ["skill", "other"]);
  assert.equal(learner.questions[1].skill, "other");
  assert.notEqual(learner.questions[1].id, id);
  assert.deepEqual(
    play([
      { ...row, route: juniorRoutes[1] },
      { ...row, team: true },
      { ...row, rehearsal: true },
      { ...row, submitted: null },
      {
        ...row,
        results: [
          { ...mistake, open: true },
          { ...mistake, skipped: true },
        ],
      },
    ]),
    first,
  );
  const different = {
    ...row,
    submitted: 3,
    localDay: "2026-07-08",
    results: [{ id: "other-id", skill: "other", correct: true }],
  };
  assert.deepEqual(play([row, different]).story.focus, []);
  const word = { ...row, results: [{ ...mistake, practiceKind: "hunt", skill: "book" }] };
  assert.equal(play([word]).questions[0].play.kind, "spell");
});

test("a case is frozen per owner and week, unlocks one clue per solution and awards once", async () => {
  await setup();
  const pack = detectivePack();
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  const mode = { mode: "mystery", route };
  const enter = () => start(mode, "detective", null);
  const [one, two] = await Promise.all([enter(), enter()]);
  assert.equal(one.id, two.id);
  assert.notEqual((await start(mode, "other", null)).id, one.id);
  assert.equal(one.story.ending, undefined);
  assert.deepEqual(one.story.clues, []);
  assert.equal(one.questions[3].prompt, undefined);
  assert.ok(!JSON.stringify(one).includes("test first"));
  await assert.rejects(start({ ...mode, team: true }, "detective", null));
  const saved = await owned(one.id, "detective", null);
  let state = one;
  const patch = async (input) => {
    state = await saveAnswer(one.id, "detective", null, {
      v: state.v,
      index: state.index,
      ...input,
    });
  };
  await assert.rejects(patch({ nextIndex: 3 }));
  await assert.rejects(patch({ index: 3, commit: true }));
  await assert.rejects(submit(one.id, "detective", null, one.v));
  for (const [index, q] of saved.questions.entries()) {
    if (index === 0) {
      await patch({ value: q.options.find((o) => o.id !== q.answer).id, commit: true });
      assert.deepEqual(state.story.clues, []);
      await assert.rejects(patch({ nextIndex: 1 }));
      await patch({ repair: q.answer });
    } else {
      await patch({ value: q.answer, commit: true });
    }
    assert.equal(state.story.clues.length, Math.min(index + 1, 3));
    assert.deepEqual((await enter()).story.clues, state.story.clues);
    if (index < 3) await patch({ nextIndex: index + 1 });
  }
  const result = await submit(one.id, "detective", null, state.v);
  assert.ok(result.completed);
  assert.equal(result.score.correct, 3);
  assert.equal(result.results[0].repaired, true);
  assert.equal(result.story.ending, "test ending");
  assert.deepEqual(await enter(), { id: one.id, submitted: true });
  assert.equal((await history("detective")).length, 1);
  assert.equal(journey(await history("detective"), route, pack.levels[route]).next.stop, 0);
});

test("only active teachers can set an out-of-week mystery, frozen for their own class", async () => {
  await setup();
  const db = store();
  const pack = detectivePack();
  for (const entry of pack.weekly.cases[route]) entry.alternatives = alternativePuzzles();
  await saveSite(staff, { version: 2, changes: { adventures: pack } });
  const instructor = await db.save("users", teacher);
  const room = await createRoom(teacher, "Detectives");
  const { profiles } = await readPublished();
  const { items, label } = await mysteryLibrary(profiles, "en");
  assert.equal(label, pack.weekly.teacher.nameEn);
  const current = weeklyCase(pack, route, Date.now());
  const item = items.find((t) => t.route === route && t.caseIndex !== current.index);
  const entry = pack.weekly.cases[route][item.caseIndex];
  assert.ok(item.title.includes(entry.title));
  assert.ok(!JSON.stringify(items).includes(entry.first));
  const input = {
    room: room._id,
    feedback: "manual",
    retries: true,
    title: "Investigation",
    tasks: [{ id: item.id, hash: item.hash }],
  };
  for (const tierOverride of ["free", "plus", "juniors", "auto"]) {
    await assert.rejects(publish({ ...teacher, tierOverride, accountType: "teacher" }, input), {
      status: 403,
    });
  }
  await assert.rejects(publish({ ...teacher, active: false }, input), { status: 403 });
  await assert.rejects(publish({ ...teacher, _id: "another" }, input), { status: 404 });
  for (const invalid of [
    { ...item, hash: "old" },
    { ...item, id: item.id + "1" },
  ]) {
    await assert.rejects(publish(teacher, { ...input, tasks: [invalid] }), { status: 422 });
  }
  await assert.rejects(publish(teacher, { ...input, tasks: [item, item] }), { status: 422 });
  const { id } = await publish(teacher, input);
  const assignment = await db.get("assignments", id);
  assert.ok(!JSON.stringify(assignment).includes(entry.first));
  const begin = { assignment: id, task: assignment.tasks[0].id, caseIndex: current.index };
  const updated = structuredClone(pack);
  updated.weekly.cases[route][item.caseIndex].title = "Revised";
  await saveSite(staff, { version: 3, changes: { adventures: updated } });
  await assert.rejects(publish(teacher, input), { status: 422 });
  await assert.rejects(start({ mode: "mystery", route, caseIndex: item.caseIndex }, "child", null));
  const own = await start({ mode: "mystery", route }, "child", null);
  assert.equal(own.story.title, current.entry.title);
  const pupils = [];
  for (const skill of ["skill", "other"]) {
    const account = { _id: skill, role: "student", active: true };
    const session = { room, account, student: { id: "student-" + skill, account: account._id } };
    await db.save("attempts", {
      _id: "prior-" + skill,
      owner: account._id,
      access: "free",
      route,
      casual: true,
      submitted: 1,
      localDay: "2020-01-01",
      results: [{ id: "old", skill, correct: false }],
    });
    const ref = await startWork(session, begin);
    assert.deepEqual(await startWork(session, begin), ref);
    const { work } = await studentWork(session, ref.id);
    assert.equal(work.story.title, entry.title);
    assert.equal(work.questions[0].skill, skill);
    assert.equal(work.questions.at(-1).prompt, entry.prompt);
    assert.ok(!JSON.stringify(project(work)).includes(entry.first));
    pupils.push({ session, work });
  }
  const { session, work } = pupils[0];
  await assert.rejects(studentWork(pupils[1].session, work._id), { status: 404 });
  await assert.rejects(startWork(session, { ...begin, task: item.id }), { status: 404 });
  let state = project(work);
  const patch = async (values, submit = false) => {
    state = await answerWork(
      session,
      work._id,
      { v: state.v, index: state.index, ...values },
      submit,
    );
  };
  await assert.rejects(patch({}, true), { status: 409 });
  await assert.rejects(patch({ nextIndex: 2 }));
  for (const [index, q] of work.questions.entries()) {
    if (!index) {
      await patch({ value: q.options.find((o) => o.id !== q.answer).id, commit: true });
      await assert.rejects(patch({ nextIndex: 1 }));
      await patch({ repair: q.answer });
    } else {
      await patch({ value: q.answer, commit: true });
    }
    assert.equal(state.story.clues.length, Math.min(index + 1, 3));
    if (index < 3) await patch({ nextIndex: index + 1 });
  }
  await patch({}, true);
  const result = (await studentWork(session, work._id)).work;
  assert.equal(result.story.ending, entry.ending);
  assert.equal(result.score.correct, 3);
  assert.equal(result.results[0].repaired, true);
  assert.deepEqual(result.missedSkills, ["skill"]);
  assert.equal((await history(session.account._id)).length, 1);
  assert.ok((await summaries(room)).every((row) => !row.story && !row.results && !row.repairs));
  const retry = await startWork(session, { ...begin, retry: true });
  assert.notEqual(retry.id, work._id);
  const repeated = (await studentWork(session, retry.id)).work;
  assert.equal(repeated.questions.at(-1).prompt, entry.alternatives[0].prompt);
  assert.notEqual(solution(repeated.questions.at(-1)), solution(work.questions.at(-1)));
  assert.equal(repeated.questions[0].skill, "skill");
  assert.notEqual(repeated.questions[0].id, work.questions[0].id);
  await manageAssignment(teacher, { room: room._id, assignment: id, action: "close" });
  await assert.rejects(startWork(session, begin), { status: 403 });
  await db.save("users", { ...instructor, tierOverride: "free" }, instructor.v);
  assert.equal(await roomByCode(room.code), null);
});

test("a returning mystery remembers its exercises beyond the recent scoring window", () => {
  const pack = detectivePack();
  const startDay = Date.parse("2026-05-04T12:00Z");
  const day = 86400000;
  const episodes = pack.weekly.cases[route];
  pack.weekly.cases[route] = Array.from({ length: 8 }, (_, index) => ({
    ...episodes[0],
    title: "Case " + index,
    prompt: "Final " + index,
  }));
  const first = mysteryFor(pack, route, [], startDay);
  const results = first.questions.map(({ id, skill }) => ({ id, skill, correct: true }));
  const past = {
    route,
    mode: "mystery",
    submitted: startDay,
    localDay: "2026-05-04",
    casual: true,
    results,
  };
  const activity = Array.from({ length: 25 }, (_, i) => ({
    ...past,
    mode: "adventure",
    submitted: startDay + (i + 1) * day,
    localDay: new Date(startDay + (i + 1) * day).toISOString().slice(0, 10),
    results: [{ id: "exercise-" + i, skill: "skill", correct: true }],
  }));
  const next = startDay + 56 * day;
  const expected = mysteryFor(pack, route, activity, next);
  const repeated = mysteryFor(pack, route, [past, ...activity], next);
  assert.equal(repeated.story.title, first.story.title);
  assert.deepEqual(repeated.questions.at(-1), first.questions.at(-1));
  const oldIds = new Set(results.map((item) => item.id));
  assert.ok(repeated.questions.slice(0, 3).every((q) => !oldIds.has(q.id)));
  for (const ignore of [
    { team: true },
    { rehearsal: true },
    { submitted: null },
    { route: juniorRoutes[1] },
  ]) {
    assert.deepEqual(
      mysteryFor(pack, route, [{ ...past, ...ignore }, ...activity], next),
      expected,
    );
  }
});

test("a recurring word gets a new retrieval task and a supplied initial is recorded as help", () => {
  const pack = detectivePack();
  const time = Date.parse("2026-05-04T12:00Z");
  const word = { skill: "boat", practiceKind: "picture", id: "source", correct: false };
  const history = [
    {
      route,
      submitted: time - 1000,
      casual: true,
      localDay: "2026-05-03",
      results: [word],
    },
  ];
  const first = mysteryFor(pack, route, history, time);
  const record = (deck, week) => ({
    route,
    mode: "mystery",
    submitted: time + week * 7 * 86400000,
    localDay: new Date(time + week * 7 * 86400000).toISOString().slice(0, 10),
    casual: true,
    results: deck.questions.map((q, i) => ({
      id: q.id,
      skill: q.skill,
      practiceKind: q.practiceKind,
      correct: i !== 0,
    })),
  });
  assert.equal(first.questions[0].play.kind, "spell");
  history.push(record(first, 0));
  const second = mysteryFor(pack, route, history, time + 7 * 86400000);
  assert.equal(second.questions[0].type, "gap");
  history.push(record(second, 1));
  const revisit = mysteryFor(pack, route, history, time + 14 * 86400000);
  const q = revisit.questions[0];
  assert.equal(q.passage, "b___");
  assert.equal(check(q, "boat"), true);
  assert.equal(evidence({ answers: { [q.id]: "boat" }, assisted: {} }, q).helped, true);
  assert.notEqual(q.id, first.questions[0].id);
  assert.notEqual(q.id, second.questions[0].id);
});

test("return visits advance the deduction even after skipped weeks and legacy attempts", () => {
  const pack = detectivePack();
  const now = Date.parse("2026-01-05T12:00Z");
  const { entry, index } = weeklyCase(pack, route, now);
  const original = mysteryFor(pack, route, [], now);
  const baseId = route + "-case-" + index;
  const cycle = 2 * 7 * 86400000;
  const visits = [
    {
      route,
      mode: "mystery",
      casual: true,
      submitted: now,
      started: now,
      results: original.questions.map((q) => ({ id: q.id, skill: q.skill, correct: true })),
    },
  ];
  entry.alternatives = alternativePuzzles();
  const solve = (past, time) => mysteryFor(pack, route, past, time).questions.at(-1);
  assert.equal(solution(solve(visits, now + 3 * cycle)), "first");
  const issued = (id, started) => ({
    route,
    mode: "mystery",
    casual: true,
    issued: [id],
    started,
    submitted: null,
  });
  visits.push(issued(baseId + "-v1", now + 3 * cycle));
  const latest = now + 4 * cycle;
  assert.equal(solution(solve(visits, latest)), "last");
  for (const ignore of [
    { team: true },
    { rehearsal: true },
    { mode: "adventure" },
    { route: juniorRoutes[1] },
    { issued: [baseId + "0"] },
  ]) {
    const rows = [...visits, { ...issued(baseId + "-v2", latest - 1), ...ignore }];
    assert.equal(solution(solve(rows, latest)), "last");
  }
  visits.push(issued(baseId + "-v2", latest));
  assert.equal(solution(solve(visits.reverse(), latest + cycle)), entry.answer);
  // Even a browser with no retained history sees a different weekly puzzle.
  const guest = [0, 1, 2].map((i) => solution(solve([], now + i * cycle)));
  assert.equal(new Set(guest).size, 3);
});
