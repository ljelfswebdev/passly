import { challengeRound } from "../src/lib/learning/challenges.js";
import { assignedMystery } from "../src/lib/learning/mysteries.js";
import { missionFor } from "../src/lib/learning/missions.js";
import { permitted } from "../src/lib/billing/access.js";
import assert from "node:assert/strict";
import { testStore } from "../tests/adapter.js";
import { testData } from "../tests/fixtures.js";
import { readPublished, revision } from "../src/lib/admin/catalogue.js";
import { mockExams } from "../src/lib/learning/mocks.js";
import { programmeParts } from "../src/lib/learning/programme.js";
import { applyChange, check, openTask } from "../src/lib/learning/assessment.js";
import { freeze, owned, saveAnswer, start, submit } from "../src/lib/learning/attempts.js";
import { tilesFor } from "../src/lib/learning/exercises.js";
import { isJunior } from "../src/lib/learning/juniors.js";

process.env.POLITEST_DISABLE_EXTERNAL = "1";
const keysOnly = process.argv.includes("--keys-only");
const db = testStore();
globalThis.__politestTestAdapter = db;
const { profiles, lessons, papers } = await readPublished();
const exams = mockExams(profiles, papers);
assert.equal(exams.flatMap((exam) => exam.parts).length, papers.filter((p) => p.mock).length);
const counts = { keys: 0, rounds: 0, marked: 0, open: 0, drills: 0, tracks: 0, programmes: 0 };
const failures = [];

function answer(q) {
  if (openTask(q))
    return Array(q.minimum || 2)
      .fill("example")
      .join(" ");
  if (q.options) return q.answer;
  if (q.type === "pairs")
    return q.left.map((es) => q.right.indexOf(q.pairs.find((p) => p.es === es).en)).join("");
  if (q.type === "sort")
    return q.cards
      .map((text) => q.groups.findIndex((group) => group.items.includes(text)))
      .join("");
  if (q.tiles) {
    const tiles = [...q.tiles];
    return (q.turns || tilesFor(q.accepted[0]))
      .map((word) => {
        const index = tiles.indexOf(word);
        assert.ok(index >= 0, q.id);
        tiles[index] = null;
        return index;
      })
      .join(",");
  }
  if (q.replacements) {
    const words = tilesFor(q.prompt);
    for (let i = 0; i < words.length; i++) {
      for (let end = i; end < Math.min(i + 4, words.length); end++) {
        for (const choice of q.replacements) {
          const value = [i, end, choice].join(":");
          if (check(q, value)) return value;
        }
      }
    }
    assert.fail("No valid repair for " + q.id);
  }
  return q.accepted[0];
}

async function play(item, input, seen) {
  const user = {
    _id: item.id,
    role: "student",
    active: true,
    tierOverride: isJunior(item.routes[0]) ? "juniors" : "plus",
  };
  const owner = user._id;
  const round = await start(input, owner, user);
  assert.ok(round.questions.length);
  assert.ok(round.questions.every((q) => !q.answer && !q.accepted && !q.transcript && !q.feedback));
  let attempt = await owned(round.id, owner, user);
  if (attempt.pendingAudioSeconds) {
    await saveAnswer(round.id, owner, user, { startAudio: true });
    attempt = await owned(round.id, owner, user);
  }
  if (input.timed) assert.ok(attempt.deadline > Date.now());
  for (const [index, q] of attempt.questions.entries()) {
    const value = answer(q);
    assert.equal(check(q, value), openTask(q) ? null : true, q.id);
    applyChange(attempt, { index, value, commit: true });
    if (seen) seen.add(q.id);
  }
  await db.saveProgress("attempts", attempt);
  const result = await submit(round.id, owner, user);
  assert.equal(result.score.correct, result.score.total);
  assert.equal(result.score.earned, result.score.maximum);
  assert.equal(result.score.total + result.score.review, round.questions.length);
  counts.rounds++;
  counts.marked += result.score.total;
  counts.open += result.score.review;
}

async function verify(item) {
  const pack = await revision(item.hash);
  const junior = isJunior(item.routes[0]);
  for (const tierOverride of ["free", "plus", "juniors", "teacher"]) {
    const granted = tierOverride === "teacher" || tierOverride === (junior ? "juniors" : "plus");
    assert.equal(
      permitted(item, { role: "student", active: true, tierOverride }),
      item.access === "free" || granted,
      item.id,
    );
  }
  checkBank(pack.questions);
  if (item.kind === "paper") {
    const tracks = pack.questions.filter((q) => q.audio);
    for (const q of tracks) assert.ok(q.transcript && Buffer.byteLength(q.audio, "base64") > 100);
    for (const q of pack.questions)
      if (q.audioFrom) assert.ok(tracks.some((t) => t.id === q.audioFrom));
    counts.tracks += tracks.length;
    if (item.mock && tracks.length) {
      programmeParts(pack);
      counts.programmes++;
    }
    if (keysOnly) return;
    for (const timed of [false, true]) await play(item, { mode: "paper", slug: item.slug, timed });
  } else {
    checkBank(pack.drills || []);
    counts.drills += pack.drills?.length || 0;
    if (keysOnly) return;
    const seen = new Set();
    for (const [stage, sets] of Map.groupBy(pack.sets, (s) => s.stage)) {
      const size = stage === "selfTest" ? 1 : 2;
      for (let i = 0; i < sets.length; i += size)
        await play(item, { mode: "lesson", topic: item.id, stage }, seen);
    }
    assert.equal(seen.size, pack.questions.length);
  }
}
function checkBank(questions) {
  for (const source of questions) {
    const q = freeze(source);
    const value = answer(q);
    assert.equal(check(q, value), openTask(q) ? null : true, q.id);
    assert.equal(check(q, ""), openTask(q) ? null : false, q.id);
    counts.keys++;
  }
}
function verifyAdditionalBanks() {
  const { diagnostic, adventures, challenges } = testData();
  checkBank(diagnostic);
  let chapters = 0,
    cases = 0,
    paths = 0;
  for (const [route, levels] of Object.entries(adventures?.levels || {})) {
    for (const stop of levels.keys()) {
      checkBank(missionFor(adventures, route, stop, [], "2026-12-27").questions);
      chapters++;
    }
    for (const caseIndex of (adventures.weekly?.cases[route] || []).keys()) {
      checkBank(assignedMystery(adventures, { route, caseIndex }, []).questions);
      cases++;
    }
  }
  for (const [route, levels] of Object.entries(challenges?.levels || {})) {
    for (const index of levels.keys()) {
      for (const path of ["writing", "speaking"]) {
        checkBank(challengeRound(challenges, route, index, path, []));
        paths++;
      }
    }
  }
  console.log({ chapters, cases, paths });
}
verifyAdditionalBanks();

console.log({
  profiles: profiles.length,
  exams: exams.length,
  papers: papers.length,
  lessons: lessons.length,
  diagnostic: testData().diagnostic.length,
});
for (const [index, item] of [...papers, ...lessons].entries()) {
  try {
    await verify(item);
  } catch (error) {
    failures.push(item.id);
    if (failures.length <= 10)
      console.error(
        item.id,
        error.message.slice(0, 100),
        error.stack.split("\n").find((line) => line.includes(" at ")),
      );
  } finally {
    await db.remove("attempts", { owner: item.id });
  }
  if (index % 200 === 199) console.log(index + 1, counts.rounds, failures.length);
}
console.log(counts, { failed: failures.length });
if (failures.length) process.exitCode = 1;
