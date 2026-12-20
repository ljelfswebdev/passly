import { examLevels } from "./challenge-fields.js";
import { stages } from "./constants.js";
import { permitted } from "../billing/access.js";

export function nextStage(attempt) {
  return { easy: "medium", medium: "hard" }[attempt.stage];
}

export function earnedStep(a) {
  const { correct, total } = a.score || {};
  const minimum = a.mode === "tune" ? 3 : 5;
  return total >= minimum && correct / total >= 0.8 && !a.usedHints && !a.repeat;
}

// The banner, the daily plan and the result card all use the same evidence.
export function guidance(a, lessons, user, copy, review = false) {
  if (
    !copy ||
    !a?.submitted ||
    !Object.hasOwn(examLevels, a.route) ||
    !permitted(a, user) ||
    (!review && user?.route && user.route !== "unknown" && user.route !== a.route)
  )
    return null;
  const result = "/resultados/" + a._id + "#refuerzo";
  if (a.mode === "paper" && a.mock && (a.score?.incorrect || a.score?.blank)) {
    return {
      href: result,
      title: copy.recover,
      text: a.title,
      request: { mode: "recovery", attempt: a._id },
      minutes: 5,
    };
  }
  if (
    !["focus", "lesson", "tune"].includes(a.mode) ||
    !a.topic ||
    !["easy", "medium", "hard"].includes(a.stage)
  )
    return null;
  const lesson = lessons.find((l) => l.id === a.topic && permitted(l, user));
  if (!lesson) return null;
  const title = lesson.title.en;
  const level = nextStage(a);
  if (earnedStep(a)) {
    if (!level) return null;
    if (!a.format)
      return {
        href: "/gramatica/" + lesson.slug + "#practica",
        title,
        text: copy.raise + " · " + stages[level],
        request: { mode: "lesson", topic: lesson.id, stage: level },
        minutes: 10,
        advance: true,
      };
    return {
      href: "/practicar/" + lesson.slug + "?tipo=" + a.format + "&nivel=" + level,
      title,
      text: copy.raise + " · " + stages[level],
      request: { mode: "focus", topic: lesson.id, format: a.format, stage: level },
      minutes: 10,
      advance: true,
    };
  }
  const text = a.usedHints ? copy.delayed : a.score?.total < 5 || a.repeat ? copy.check : copy.same;
  return { href: result, title, text, request: { mode: "tune", attempt: a._id }, minutes: 5 };
}
