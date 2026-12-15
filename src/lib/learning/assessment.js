import {
  sortReview,
  repaired,
  answered,
  arranged,
  validSelection,
  pairReview,
} from "./exercises.js";
import { sameEnglish, translationHint } from "./english.js";
import { RequestError } from "../request-error.js";
export const normalized = (value, rule = {}) => {
  let s = String(value ?? "")
    .normalize("NFC")
    .replace(/[‘’]/gu, "'")
    .trim()
    .replace(/\s+/gu, " ");
  if (!rule["caseSensitive"]) s = s.toLocaleLowerCase("en-GB");
  if (rule["ignorePunctuation"]) s = s.replace(/[!.?]+$/, "");
  return s;
};
export const openTask = (q) => ["writing", "speaking"].includes(q.type);
export function solution(q) {
  if (q.type === "dialogue") return q.turns.join("\n");
  if (q.type === "sort")
    return q.groups.map((g) => g.label + " · " + g.items.join(", ")).join("\n");
  if (q.type === "pairs") return q.pairs.map((p) => p.es + " → " + p.en).join("\n");
  if (["translation", "correction", "arrange"].includes(q.type)) return q.accepted[0];
  return q.options?.find((o) => o.id === q.answer)?.text || q.accepted?.join(" / ") || q.model;
}
export function answerText(q, a) {
  if (q.replacements) return repaired(q, a);
  if (q.type === "sort")
    return sortReview(q, a)
      .map((r) => r.es + " → " + (r.given || "—"))
      .join("\n");
  if (q.type === "dialogue") return arranged(q, a);
  if (q.type === "pairs")
    return pairReview(q, a)
      .map((p) => p.es + " → " + (p.given || "—"))
      .join("\n");
  if (q.type === "arrange") return arranged(q, a);
  return q.options?.find((o) => o.id === a)?.text ?? a;
}
export function check(q, value) {
  if (openTask(q)) return null;
  if (!answered(q, value) || !validSelection(q, value)) return false;
  if (q.type === "sort") return sortReview(q, value).every((r) => r.correct);
  if (q.type === "dialogue") return arranged(q, value) === solution(q);
  if (q.replacements) value = repaired(q, value);
  if (q.type === "pairs") return pairReview(q, value).every((row) => row.correct);
  if (q.type === "arrange")
    return q.accepted.some(
      (a) =>
        normalized(a, { ignorePunctuation: true }) ===
        normalized(arranged(q, value), { ignorePunctuation: true }),
    );
  if (
    ["translation", "correction"].includes(q.type) &&
    !q.caseSensitive &&
    q.ignorePunctuation !== false
  )
    return q.accepted.some((a) => sameEnglish(value, a));
  return q.options
    ? value === q.answer
    : q.accepted.some((a) => normalized(a, q) === normalized(value, q));
}
export function publicQuestion(q) {
  const { id, prompt, type, options, passage, group, image, minimum, topicId, slug } = q;
  return {
    id,
    prompt,
    type,
    options,
    passage,
    group,
    image,
    hasAudio: q.hasAudio,
    audioFrom: q.audioFrom,
    imageAlt: q.imageAlt,
    minimum,
    topicId,
    slug,
    left: q.left,
    right: q.right,
    tiles: q.tiles,
    slots: q.slots,
    cards: q.cards,
    labels: q.labels,
    replacements: q.replacements,
  };
}
export function correction(q, value) {
  const correct = check(q, value);
  return {
    correct,
    pairs:
      q.type === "pairs"
        ? pairReview(q, value)
        : q.type === "sort"
          ? sortReview(q, value)
          : undefined,
    sorted: q.type === "sort",
    note:
      q.type === "translation" && !correct && value?.trim()
        ? translationHint(value, q.accepted)
        : undefined,
    alternatives: ["translation", "correction", "arrange"].includes(q.type)
      ? q.accepted.slice(1)
      : undefined,
    answer: solution(q),
    given: answerText(q, value) || "Sin responder",
    feedback: q.feedback,
    checklist: q.checklist,
  };
}
export function marks(questions, answers) {
  let correct = 0,
    blank = 0,
    incorrect = 0,
    review = 0;
  for (const q of questions) {
    if (openTask(q)) review++;
    else if (!answered(q, answers[q.id])) blank++;
    else if (check(q, answers[q.id])) correct++;
    else incorrect++;
  }
  return { correct, incorrect, blank, total: correct + incorrect + blank, review };
}
export function applyChange(a, input) {
  const { index, value, flag, hint, commit } = input;
  const q = a.questions[index];
  if (!Number.isInteger(index) || !q) throw new RequestError("Pregunta incorrecta.");
  const id = q.id;
  if (typeof flag === "boolean") a.flags[id] = flag;
  if (hint && a.practice && a.stage === "easy" && !a.checked[id]) a.assisted[id] = true;
  if (value !== undefined && !a.checked[id]) {
    if (
      typeof value !== "string" ||
      value.length > (openTask(q) ? 5000 : 250) ||
      !validSelection(q, value) ||
      (q.options && value && !q.options.some((o) => o.id === value))
    )
      throw new RequestError("Respuesta incorrecta.");
    a.answers[id] = value;
  }
  if (commit && a.practice && answered(q, a.answers[id])) a.checked[id] = true;
  a.index = index;
  return a;
}
export function project(a) {
  // Closed attempts only redirect the player. The results page checks the
  // current plan before it serves any questions or corrections.
  if (a.submitted) return { id: a._id, submitted: true };
  return {
    id: a._id,
    title: a.title,
    stage: a.stage,
    mode: a.mode,
    deadline: a.deadline,
    ...(a.pendingAudioSeconds && { pendingAudioSeconds: a.pendingAudioSeconds }),
    ...(a.playback && { playback: a.playback }),
    serverTime: Date.now(),
    index: a.index,
    questions: a.questions.map(publicQuestion),
    flags: a.flags,
    answers: a.answers,
    v: a.v,
    practice: a.practice,
    repeat: a.repeat,
    submitted: false,
    hints: Object.fromEntries(
      a.questions.filter((q) => a.assisted[q.id]).map((q) => [q.id, q.hint]),
    ),
    corrections: Object.fromEntries(
      a.questions
        .filter((q) => a.checked[q.id] && a.practice)
        .map((q) => [q.id, correction(q, a.answers[q.id])]),
    ),
  };
}
