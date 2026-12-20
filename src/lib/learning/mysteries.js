import { createHash } from "node:crypto";
import { RequestError } from "../request-error.js";
import { skillHistory } from "./adventures.js";
import { normalized, openTask, solution } from "./assessment.js";
import { isJunior, palette } from "./juniors.js";
import { buildTurn, chapterTurns, wordReview } from "./missions.js";
import { dayKey } from "./progress.js";

const weekLength = 7 * 86400000;
const recentRounds = 20;

// Use the learner's local calendar date. UTC arithmetic on that date avoids
// shifting a release by an hour when the local clocks change.
export function mysteryWeek(now, zone) {
  const date = new Date(dayKey(now, zone) + "T00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return {
    week: dayKey(+date, "UTC"),
    next: dayKey(+date + weekLength, "UTC"),
    number: Math.floor(+date / weekLength),
  };
}

export function weeklyCase(pack, route, now, zone) {
  const list = isJunior(route) && pack?.weekly?.cases?.[route];
  if (!list?.length) return null;
  const calendar = mysteryWeek(now, zone);
  const index = calendar.number % list.length;
  return { ...calendar, index, entry: list[index] };
}

export function mysteryId(owner, route, week) {
  return createHash("sha256")
    .update(JSON.stringify(["mystery", owner, route, week]))
    .digest("hex")
    .slice(0, 32);
}

function caseVisits(history, route, caseId) {
  return history
    .filter((round) => {
      if (
        round.route !== route ||
        round.mode !== "mystery" ||
        !round.casual ||
        round.team ||
        round.rehearsal
      )
        return false;
      const id = round.issued?.at(-1) ?? round.results?.at(-1)?.id;
      return id === caseId || id?.startsWith(caseId + "-v");
    })
    .sort((a, b) => (b.started ?? b.submitted) - (a.started ?? a.submitted));
}

function selectFinale(entry, caseId, visits, cycle) {
  // The original, unsuffixed ID also covers attempts frozen before the
  // introduction of alternatives. A resumed attempt never comes through here.
  const puzzles = [entry, ...(entry.alternatives || [])];
  const latest = visits[0];
  const lastId = latest?.issued?.at(-1) ?? latest?.results?.at(-1)?.id;
  const lastIndex = lastId === caseId ? 0 : Number(lastId?.slice(caseId.length + 2));
  // Calendar rotation still gives a fresh puzzle on devices whose guest
  // history has expired. Retained visits take precedence after skipped weeks.
  const index = (Number.isInteger(lastIndex) ? lastIndex + 1 : cycle) % puzzles.length;
  return {
    puzzle: puzzles[index],
    id: index === 0 ? caseId : caseId + "-v" + index,
  };
}

function priorities(history, route, lastCase) {
  const personal = history
    .filter((a) => a.route === route && a.submitted && a.casual && !a.team && !a.rehearsal)
    .sort((a, b) => b.submitted - a.submitted);
  // Look beyond the recent scoring window. Frequent players may have
  // completed many other games since this particular story last appeared.
  const previous = lastCase?.results.slice(0, -1) || [];
  const { due, independent } = skillHistory(personal, route);
  const scores = new Map();
  const seen = new Map();
  for (const [age, round] of personal.slice(0, recentRounds).entries()) {
    for (const item of round.results) {
      if (!item.skill || item.open || item.skipped) continue;
      if (!seen.has(item.id)) seen.set(item.id, age);
      const weight = !item.correct ? 3 : item.helped ? 2 : -1;
      scores.set(item.skill, (scores.get(item.skill) || 0) + weight / (age + 1));
    }
  }
  due.sort((a, b) => (scores.get(b.skill) || 0) - (scores.get(a.skill) || 0));
  return {
    due,
    seen,
    previousIds: new Set(previous.map((item) => item.id)),
    previousBySkill: new Map(previous.map((item) => [item.skill, item.id])),
    // Give recently recovered skills a short break, then include them in spaced practice.
    recovered: new Set(
      independent
        .filter((item) => item.recalled && seen.get(item.id) < 3)
        .map((item) => item.skill),
    ),
  };
}

// Picture options often include an emoji in front of the English answer.
function answerKey(text) {
  return normalized(text.replace(/^[^a-z0-9]+/i, ""), { ignorePunctuation: true });
}

function exercises(pack, route, history, number, finale, lastCase) {
  const chapters = pack.levels[route];
  const pool = chapters
    .flatMap((_, i) => chapterTurns(chapters, route, i))
    .filter((q) => !openTask(q));
  const practice = pack.weekly.practice?.[route] || [];
  for (const [i, turn] of practice.entries()) {
    pool.push(
      buildTurn(turn, route + "-practice-" + i, { skill: pack.weekly.labels.badge }, chapters),
    );
  }
  const { due, seen, previousIds, previousBySkill, recovered } = priorities(
    history,
    route,
    lastCase,
  );
  const answer = answerKey(solution(finale));
  const offset = (number * 3) % pool.length;
  const rotated = pool.slice(offset).concat(pool.slice(0, offset));
  // The feedback for a practice turn should not solve the final puzzle.
  const safe = rotated.filter((q) => {
    const answers = q.type === "gap" ? q.accepted : [solution(q)];
    return !answers.some((text) => answerKey(text) === answer);
  });
  const choices = safe.length >= 3 ? safe : rotated;
  const selected = [];
  const focus = [];
  const unused = (q) => !selected.some((picked) => picked.id === q.id);
  function prefer(options, predicate) {
    const matches = options.filter(predicate);
    return matches.length ? matches : options;
  }

  function choose(options, missedId) {
    // A new example is required to demonstrate recall. Keep targeting a
    // difficult skill even when a small bank means repeating an exercise.
    let candidates = prefer(options, (q) => q.id !== missedId);
    candidates = prefer(candidates, (q) => !previousIds.has(q.id));
    if (!missedId) {
      // Use spare turns to explore other skills before revisiting one the
      // learner has already demonstrated independently on a later day.
      candidates = prefer(candidates, (q) => !selected.some((p) => p.skill === q.skill));
      candidates = prefer(candidates, (q) => !recovered.has(q.skill));
      candidates = prefer(candidates, (q) => !previousBySkill.has(q.skill));
    }
    candidates = prefer(candidates, (q) => !seen.has(q.id) || seen.get(q.id) > 0);
    candidates = prefer(candidates, (q) => !seen.has(q.id));
    candidates = prefer(candidates, (q) => !selected.some((p) => p.play.kind === q.play.kind));
    return candidates.sort(
      (a, b) => (seen.get(b.id) ?? recentRounds) - (seen.get(a.id) ?? recentRounds),
    )[0];
  }
  for (const item of due) {
    if (selected.length === 3) break;
    let question = choose(
      choices.filter((q) => q.skill === item.skill && unused(q)),
      item.id,
    );
    if (
      !question &&
      item.practiceKind &&
      item.skill !== answer &&
      /^[a-z]{2,10}$/.test(item.skill) &&
      (item.practiceKind !== "paint" || Object.hasOwn(palette, item.skill)) &&
      !selected.some((q) => q.play.recall)
    ) {
      question = wordReview(pack, item, previousBySkill.get(item.skill));
      if (question.type === "arrange") question.play.kind = "spell";
    }
    if (question) {
      selected.push(question);
      focus.push(item.skill);
    }
  }
  while (selected.length < 3) {
    selected.push(choose(choices.filter(unused)));
  }
  return { selected, focus };
}

export function mysteryFor(pack, route, history, now, zone) {
  const current = weeklyCase(pack, route, now, zone);
  return buildMystery(pack, route, history, current);
}

// The assignment fixes the episode. Each pupil's practice is selected at first play.
export function assignedMystery(pack, task, history) {
  const { route, caseIndex: index } = task;
  const entry = pack.weekly.cases[route]?.[index];
  return buildMystery(pack, route, history, entry && { index, number: index, entry });
}

function buildMystery(pack, route, history, current) {
  if (!current) throw new RequestError("Ejercicio no disponible.", 404);
  const { week, number, index, entry } = current;
  const caseId = route + "-case-" + index;
  const visits = caseVisits(history, route, caseId);
  const cycle = week ? Math.floor(number / pack.weekly.cases[route].length) : 0;
  const { puzzle, id } = selectFinale(entry, caseId, visits, cycle);
  const { title, opening, target } = entry;
  const { first, second, third, prize, home, ending } = puzzle;
  const labels = pack.weekly.labels;
  const finale = buildTurn(
    { ...puzzle, target, kind: "pick", passage: [first, second, third].join("\n") },
    id,
    { skill: labels.badge },
    [],
  );
  const lastCase = visits.find((round) => round.submitted && round.results);
  const { selected, focus } = exercises(pack, route, history, number, finale, lastCase);
  // The reveal and unreleased clues stay with the private frozen questions.
  finale.resolution = ending;
  return {
    story: { ...(week && { week }), title, opening, prize, home, skill: target, focus, labels },
    questions: [...selected, finale],
  };
}
