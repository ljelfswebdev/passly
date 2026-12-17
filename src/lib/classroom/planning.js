import { normalizeQuery } from "../learning/topic-filter.js";
import { formats } from "../learning/exercises.js";
import { juniorLevels } from "../learning/juniors.js";

// Topic names and contexts are stored separately, often in two languages.
export function lessonSearch(query) {
  const terms = normalizeQuery(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return (...fields) => {
    if (!terms.length) return true;
    const text = normalizeQuery(fields.filter(Boolean).join(" "));
    return terms.every((term) => text.includes(term));
  };
}

const gameFormats = ["memory", "picture", "hunt"];

export function teachingFormats(copy = {}) {
  return {
    ...(copy.formatNames || formats),
    ...(copy.memoryGame && {
      memory: copy.memoryGame,
      picture: copy.pictureGame,
      hunt: copy.wordGame,
    }),
  };
}

export function classroomFormat(question) {
  return gameFormats.includes(question.play?.kind) ? question.play.kind : question.type;
}

export function byDifficulty(pack) {
  if (!Object.hasOwn(juniorLevels, pack.topic.level)) return undefined;
  const groups = new Map();
  for (const question of [...pack.questions, ...(pack.drills || [])]) {
    if (!groups.has(question.stage)) groups.set(question.stage, new Set());
    groups.get(question.stage).add(classroomFormat(question));
  }
  return Object.fromEntries(Array.from(groups, ([stage, set]) => [stage, [...set]]));
}

// Keep the same sequence in the teacher's preview and in the published lesson.
// Each plan uses non-overlapping rounds from a single level and topic.
export function lessonSequence(groups, stage) {
  if (stage === "selfTest") return [];
  const byType = new Map(groups.map((group) => [group.format, group.rounds[0]]));
  const order = {
    easy: ["picture", "memory", "single"],
    medium: ["picture", "pairs", "single"],
    hard: ["single", "sort", "arrange"],
  };
  const rounds = order[stage]?.map((key) => byType.get(key)) || [];
  return rounds.every(Boolean) ? rounds : [];
}
