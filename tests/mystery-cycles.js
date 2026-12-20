import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { check, solution } from "../src/lib/learning/assessment.js";
import { sign } from "../src/lib/auth.js";
import { juniorRoutes } from "../src/lib/learning/juniors.js";

const week = 7 * 86400000;

// These accounts and their clocks exist only inside the isolated route test.
async function learner(db, pattern, end) {
  const owner = randomUUID();
  const token = randomUUID();
  await db.save("users", {
    _id: owner,
    role: "student",
    name: "Test",
    email: owner + "@example.test",
    active: true,
    version: 1,
    zone: "Europe/London",
  });
  await db.save("sessions", {
    _id: sign(token),
    owner,
    version: 1,
    created: Date.now(),
    expireAt: new Date(end),
  });
  return {
    owner,
    pattern,
    cookies: new Map([["politest_session", token]]),
    visits: new Map(),
    focus: new Map(),
  };
}

function wrongAnswer(q, correct) {
  if (q.options) return q.options.find((o) => o.id !== correct).id;
  if (q.type !== "arrange") return "incorrect";
  const indices = correct.split(",");
  const different = indices.findIndex((i) => q.tiles[i] !== q.tiles[indices[0]]);
  assert.ok(different > 0);
  [indices[0], indices[different]] = [indices[different], indices[0]];
  return indices.join(",");
}

async function finish({ api, gameAnswer }, play, stored, struggle, pattern) {
  const path = "attempts/" + play.id;
  let state = play;
  for (const [index, q] of stored.questions.entries()) {
    const patch = async (change) => {
      state = await api(path, { index, v: state.v, ...change }, "PATCH");
    };
    assert.equal(state.index, index);
    assert.equal(state.questions[index].prompt, q.prompt);
    assert.equal(state.story.clues.length, Math.min(index, 3));
    const correct = gameAnswer(q);
    if (q === struggle && pattern === "repair") {
      await patch({ value: wrongAnswer(q, correct), commit: true });
      assert.equal(state.corrections[q.id].correct, false);
      assert.equal(state.story.clues.length, index);
      await patch({ repair: correct });
      assert.equal(state.fixed[q.id], true);
    } else {
      if (q === struggle) await patch({ hint: true });
      await patch({ value: correct, commit: true });
      assert.equal(state.corrections[q.id].correct, true);
    }
    assert.equal(state.story.clues.length, Math.min(index + 1, 3));
    if (index < 3) await patch({ nextIndex: index + 1 });
  }
  await api(path + "/submit", { v: state.v });
}

async function runCase(context, pupil, route, weekNumber, cases, otherSkill) {
  const { api, db, visit, switchSession } = context;
  switchSession(pupil.cookies);
  const input = { mode: "mystery", route };
  const play = await api("attempts", input);
  const stored = await db.get("attempts", play.id);
  assert.equal(stored.owner, pupil.owner);
  assert.ok((await visit("/intentos/" + play.id)).body.includes("case-book"));
  assert.equal((await api("attempts", input)).id, play.id);

  const practice = stored.questions.slice(0, 3);
  const finale = stored.questions.at(-1);
  const answer = solution(finale)
    .replace(/^[^a-z0-9]+/i, "")
    .toLowerCase();
  for (const q of practice) {
    const answers = q.type === "gap" ? q.accepted : [solution(q)];
    assert.ok(
      !answers.some((text) => text.replace(/^[^a-z0-9]+/i, "").toLowerCase() === answer),
      "Practice revealed the answer for " + finale.id,
    );
  }
  const expected = pupil.focus.get(route);
  // Only last week's missed or hinted skill is due. All earlier difficulties
  // were answered unaided on a different example the following week.
  assert.deepEqual(stored.story.focus, expected ? [expected.skill] : []);
  if (expected) {
    assert.equal(practice[0].skill, expected.skill);
    assert.notEqual(practice[0].id, expected.id);
  }
  const storyKey = route + "/" + stored.story.title;
  const entry = cases.find((item) => item.title === stored.story.title);
  const puzzles = [entry, ...(entry.alternatives || [])];
  const visits = pupil.visits.get(storyKey) || [];
  assert.equal(visits.length, Math.floor(weekNumber / cases.length));
  const chosen = puzzles.find((puzzle) => puzzle.prompt === finale.prompt);
  assert.ok(chosen);
  assert.equal(solution(finale), chosen.answer);
  // Compare every shuffled option with the editor's expected answer. A
  // successful click alone would miss a second option that also earns credit.
  assert.equal(finale.options.length, 3);
  assert.equal(new Set(finale.options.map((option) => option.id)).size, 3);
  assert.deepEqual(
    finale.options.filter((option) => check(finale, option.id)).map((option) => option.text),
    [chosen.answer],
  );
  assert.equal(finale.passage, [chosen.first, chosen.second, chosen.third].join("\n"));
  assert.equal(finale.resolution, chosen.ending);
  assert.equal(finale.feedback.es, chosen.why);
  assert.equal(finale.play.help, chosen.help);
  const publicData = JSON.stringify(play);
  for (const puzzle of puzzles) {
    for (const field of ["first", "second", "third", "ending", "home"]) {
      assert.ok(!publicData.includes(puzzle[field]), "Premature reveal in " + finale.id);
    }
  }
  for (const prior of visits.slice(visits.length - Math.min(visits.length, puzzles.length - 1))) {
    const old = prior.questions.at(-1);
    assert.notEqual(old.id, finale.id);
    assert.notEqual(old.prompt, finale.prompt);
    assert.notEqual(solution(old), solution(finale));
    assert.ok(old.passage.split("\n").every((clue) => !finale.passage.split("\n").includes(clue)));
  }
  const previous = visits.at(-1);
  visits.push(stored);
  pupil.visits.set(storyKey, visits);
  if (previous) {
    assert.notEqual(previous._id, play.id);
    for (const q of practice) {
      assert.ok(
        !previous.questions.some((old) => old.id === q.id || old.prompt === q.prompt),
        "Repeated practice in " + finale.id + " for " + pupil.pattern,
      );
    }
  }

  // Introduce one new difficulty away from the recovery turn. The two
  // supported learners should have different needs on the same calendar date.
  const struggle =
    pupil.pattern === "independent"
      ? null
      : practice.slice(1).find((q) => q.skill !== otherSkill && q.skill !== expected?.skill);
  if (pupil.pattern !== "independent") assert.ok(struggle);
  pupil.focus.set(route, struggle);
  await finish(context, play, stored, struggle, pupil.pattern);
  const result = await db.get("attempts", play.id);
  assert.equal(result.completed, true);
  assert.equal(result.story.ending, finale.resolution);
  assert.equal(result.score.correct, pupil.pattern === "repair" ? 3 : 4);
  assert.ok((await visit("/resultados/" + play.id)).body.includes("dino-recap"));
  assert.equal((await api("attempts", input)).submitted, true);
  return struggle?.skill;
}

export async function testMysteryCycles(context) {
  const { db } = context;
  const { cases } = (await db.get("site", "main")).adventures.weekly;
  // Cover every finale and the first week back at the start of its rotation.
  const cycles = Math.max(
    ...Object.values(cases)
      .flat()
      .map((entry) => (entry.alternatives?.length || 0) + 2),
  );
  const length = Math.max(...juniorRoutes.map((route) => cases[route].length));
  const realNow = Date.now;
  const first = realNow() + week;
  const pupils = [];
  for (const pattern of ["independent", "repair", "hint"]) {
    pupils.push(await learner(db, pattern, first + cycles * length * week));
  }
  let count = 0;
  try {
    for (let index = 0; index < cycles * length; index++) {
      Date.now = () => first + index * week;
      for (const route of juniorRoutes) {
        const size = cases[route].length;
        if (index >= size * cycles) continue;
        let otherSkill;
        for (const pupil of pupils) {
          otherSkill = await runCase(context, pupil, route, index, cases[route], otherSkill);
          count++;
        }
      }
    }
  } finally {
    Date.now = realNow;
  }
  console.log(
    cycles,
    "mystery cycles passed",
    count,
    "completed cases across",
    pupils.length,
    "profiles",
  );
}
