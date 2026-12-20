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
  if (q.play?.kind === "spell") return q.accepted[0].replaceAll(" ", "");
  if (q.type === "dialogue") return q.turns.join("\n");
  if (q.type === "sort")
    return q.groups.map((g) => g.label + " · " + g.items.join(", ")).join("\n");
  if (q.type === "pairs") return q.pairs.map((p) => p.es + " → " + p.en).join("\n");
  if (["translation", "correction", "arrange"].includes(q.type)) return q.accepted[0];
  return q.options?.find((o) => o.id === q.answer)?.text || q.accepted?.join(" / ") || q.model;
}
export function answerText(q, a) {
  if (q.play?.kind === "spell") return arranged(q, a).replaceAll(" ", "");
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
    ...(q.play && { play: q.play }),
    ...(q.checkpoint && { checkpoint: true }),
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
// Only editorially supplied segment boundaries earn partial marks.
// Match complete tokens at the correct edge of a single accepted variant.
export function rawMarks(q, value, correct = check(q, value)) {
  if (correct === null) return 0;
  if (correct) return q.weight || 1;
  if (!q.credit || typeof value !== "string") return 0;
  const text = normalized(value, q);
  const tokens = text.split(/\s+/u);
  const limit = q.maxWords || 6;
  const length = tokens.reduce(
    (total, token) => total + (/(n't|'(d|ll|m|re|ve))$/u.test(token) ? 2 : 1),
    0,
  );
  if (length < limit - 3 || length > limit) return 0;
  const keyword = q.prompt.match(/\b[A-Z]{2,}\b/u)?.[0]?.toLowerCase();
  if (
    keyword &&
    !tokens.some(
      (t) =>
        t === keyword ||
        t === keyword + "n't" ||
        t.startsWith(keyword + "'") ||
        (keyword === "can" && t === "can't"),
    )
  )
    return 0;
  return Number(
    q.credit.some((row) => {
      const [left, right] = row.split("|").map((part) => normalized(part, q));
      return (
        text === left || text === right || text.startsWith(left + " ") || text.endsWith(" " + right)
      );
    }),
  );
}
export function correction(q, value) {
  const correct = check(q, value);
  return {
    correct,
    ...(q.weight && { points: rawMarks(q, value, correct), weight: q.weight }),
    ...(q.reasons && { reason: q.reasons[q.options.findIndex((option) => option.id === value)] }),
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
  let earned = 0,
    maximum = 0,
    weighted = false;
  let correct = 0,
    blank = 0,
    incorrect = 0,
    review = 0;
  for (const q of questions) {
    if (!openTask(q)) {
      weighted ||= Boolean(q.weight);
      maximum += q.weight || 1;
      earned += rawMarks(q, answers[q.id]);
    }
    if (openTask(q)) review++;
    else if (!answered(q, answers[q.id])) blank++;
    else if (check(q, answers[q.id])) correct++;
    else incorrect++;
  }
  return {
    correct,
    incorrect,
    blank,
    total: correct + incorrect + blank,
    review,
    ...(weighted && { earned, maximum }),
  };
}
export function solved(a, q) {
  return !!a.checked[q.id] && check(q, a.repairs?.[q.id] ?? a.answers[q.id]) === true;
}

export function challengeComplete(a) {
  return a.questions.every((q) =>
    openTask(q) ? a.drafts?.[q.id] && a.answers[q.id]?.trim() : a.checked[q.id],
  );
}

export function applyChange(a, input) {
  const { index, value, flag, hint, commit, nextIndex = index } = input;
  const q = a.questions[index];
  if (!Number.isInteger(index) || !q) throw new RequestError("Pregunta incorrecta.");
  if (!Number.isInteger(nextIndex) || !a.questions[nextIndex])
    throw new RequestError("Pregunta incorrecta.");
  const id = q.id;
  if (
    a.mode === "mystery" &&
    (index !== a.index || (nextIndex !== index && (nextIndex !== index + 1 || !solved(a, q))))
  ) {
    throw new RequestError("Pregunta incorrecta.");
  }
  if (
    a.challenge &&
    (index !== a.index || (nextIndex !== index && (nextIndex !== index + 1 || !a.checked[id])))
  ) {
    throw new RequestError("Pregunta incorrecta.");
  }
  const previous = [a.index, a.flags[id], a.assisted[id], a.answers[id], a.checked[id], a.souvenir];
  if (input.souvenir !== undefined) {
    if (
      !a.casual ||
      !a.story ||
      a.team ||
      index !== a.questions.length - 1 ||
      ![a.story.prize, "🌟", "🏅"].includes(input.souvenir)
    ) {
      throw new RequestError("Respuesta incorrecta.");
    }
    // Picking a prize can flush a pending story or speaking answer in the same request.
    if (input.repair !== undefined) throw new RequestError("Respuesta incorrecta.");
  }
  if (input.repair !== undefined) {
    if (
      !a.casual ||
      !a.practice ||
      a.timed ||
      (a.assignment && a.mode !== "mystery") ||
      !a.checked[id] ||
      check(q, a.answers[id]) !== false ||
      typeof input.repair !== "string" ||
      input.repair.length > 250 ||
      !validSelection(q, input.repair) ||
      (q.options && input.repair && !q.options.some((o) => o.id === input.repair))
    ) {
      throw new RequestError("Respuesta incorrecta.");
    }
    a.repairs ??= {};
    if (check(q, a.repairs[id]) || a.repairs[id] === input.repair) return false;
    a.repairs[id] = input.repair;
    return true;
  }
  if (typeof flag === "boolean") a.flags[id] = flag;
  if (hint && a.practice && (a.stage === "easy" || a.casual) && !a.checked[id])
    a.assisted[id] = true;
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
  if (input.saveDraft === true) {
    if (
      !openTask(q) ||
      a.timed ||
      a.deadline ||
      a.pendingAudioSeconds ||
      a.checked[id] ||
      !a.answers[id]?.trim()
    )
      throw new RequestError("Respuesta incorrecta.");
    a.drafts ??= {};
    if (!a.drafts[id]) {
      a.drafts[id] = a.answers[id];
      return true;
    }
  }
  if (commit && a.practice && (!a.challenge || !openTask(q)) && answered(q, a.answers[id]))
    a.checked[id] = true;
  if (input.souvenir !== undefined) a.souvenir = input.souvenir;
  a.index = nextIndex;
  const current = [a.index, a.flags[id], a.assisted[id], a.answers[id], a.checked[id], a.souvenir];
  return current.some((value, i) => value !== previous[i]);
}
export function project(a) {
  // Closed attempts only redirect the player. The results page checks the
  // current plan before it serves any questions or corrections.
  if (a.submitted) return { id: a._id, submitted: true };
  const weekly = a.mode === "mystery";
  const clues = weekly
    ? a.questions
        .at(-1)
        .passage.split("\n")
        .filter((_, i) => solved(a, a.questions[i]))
    : [];
  // The speaking prompt and award can name or depict the solution.
  const story = weekly
    ? {
        title: a.story.title,
        opening: a.story.opening,
        week: a.story.week,
        labels: a.story.labels,
        clues,
      }
    : a.story;
  return {
    id: a._id,
    title: a.title,
    ...(a.casual && {
      casual: true,
      story,
      souvenir: a.souvenir,
      team: !!a.team,
      repairs: a.repairs || {},
      fixed: Object.fromEntries(
        a.questions.filter((q) => a.repairs?.[q.id]).map((q) => [q.id, check(q, a.repairs[q.id])]),
      ),
    }),
    challenge: a.challenge,
    coach: a.coach,
    drafts: a.drafts,
    route: a.route,
    timed: a.timed,
    stage: a.stage,
    mode: a.mode,
    deadline: a.deadline,
    ...(a.pendingAudioSeconds && { pendingAudioSeconds: a.pendingAudioSeconds }),
    ...(a.playback && { playback: a.playback }),
    serverTime: Date.now(),
    index: a.index,
    questions: a.questions.map((q, i) => {
      if ((weekly || a.challenge) && i > a.index) return { id: q.id };
      const item = publicQuestion(q);
      if (openTask(q) && !a.timed && !a.deadline && !a.pendingAudioSeconds) {
        return { ...item, checklist: q.checklist, ...(a.drafts?.[q.id] && { twist: q.twist }) };
      }
      if (
        a.story &&
        !openTask(q) &&
        !a.checked[q.id] &&
        !a.assisted[q.id] &&
        q.play.kind !== "paint"
      ) {
        item.play = { ...item.play };
        delete item.play.help;
      }
      return item;
    }),
    flags: a.flags,
    answers: a.answers,
    v: a.v,
    practice: a.practice,
    repeat: a.repeat,
    submitted: false,
    hints: Object.fromEntries(
      a.questions.filter((q) => a.assisted[q.id]).map((q) => [q.id, q.hint || q.play?.help]),
    ),
    corrections: Object.fromEntries(
      a.questions
        .filter((q) => a.checked[q.id] && a.practice)
        .map((q) => [q.id, correction(q, a.answers[q.id])]),
    ),
  };
}
