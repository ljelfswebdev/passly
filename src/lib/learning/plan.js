import { guidance } from "./progression.js";
import { stageList, stages } from "./constants.js";
import { stageResult } from "./progress.js";
import { isJunior } from "./juniors.js";
import { membership, permitted } from "../billing/access.js";
export function resumeAttempt(history, user, now = Date.now()) {
  return history
    .filter(
      (a) =>
        !a.submitted &&
        a.mode !== "offline" &&
        (a.deadline ? a.deadline > now : permitted(a, user)),
    )
    .sort((a, b) => (b.lastActive ?? b.started) - (a.lastActive ?? a.started))[0];
}
export function nextTask(history, lessons, user, settings) {
  const draft = resumeAttempt(history, user);
  if (draft)
    return {
      title: draft.title,
      href: "/intentos/" + draft._id,
      text: "Continúa donde lo dejaste. Tus respuestas están guardadas.",
    };
  if (!history.length)
    return {
      title: settings.diagnosticPage.label,
      text: settings.diagnosticPage.intro,
      href: "/diagnostico",
    };
  const last = history.find((a) => a.topic);
  const route =
    user?.route && user.route !== "unknown"
      ? user.route
      : history.find((a) => a.route && a.route !== "unknown")?.route;
  const available = lessons.filter((l) => permitted(l, user));
  const selected = available.filter((l) => l.routes?.includes(route));
  const allowed = selected.length
    ? selected
    : available.filter((l) => isJunior(l.routes?.[0]) === (membership(user) === "juniors"));
  const recent = history.find((a) => a.submitted);
  const advice = guidance(recent, lessons, user, settings.challenges);
  if (advice) return advice;
  const diagnostic = recent?.mode === "diagnostic" ? recent : null;
  if (
    diagnostic &&
    (!route || diagnostic.route === route) &&
    diagnostic.results?.some((r) => r.correct === false)
  ) {
    return {
      title: settings.studio?.due || diagnostic.title,
      text: settings.diagnosticPage.label,
      href: "/resultados/" + diagnostic._id,
    };
  }
  const latest = allowed.find((l) => l.id === last?.topic);
  if (latest && last.mode === "focus" && (!settings.challenges || isJunior(last.route))) {
    const next = { easy: "medium", medium: "hard" }[last.stage];
    return {
      title: latest.title.en,
      href: "/practicar/" + latest.slug + "?tipo=" + last.format + "&nivel=" + (next || "hard"),
      text: next
        ? "Sigue con el nivel " + stages[next] + "."
        : "Prueba otro tipo de ejercicio de este tema.",
    };
  }
  for (const t of [allowed.find((l) => l.id === last?.topic), ...allowed].filter(Boolean)) {
    const stage = stageList.find((s) => !stageResult(history, t.id, s).done);
    if (stage)
      return {
        title: t.title.en,
        text: "Siguiente paso · " + stages[stage] + " · 10 preguntas",
        href: "/gramatica/" + t.slug + "#practica",
      };
  }
  return {
    title: "Repaso rápido",
    href: "/practicar",
    text: "Refuerza lo aprendido con siete preguntas.",
  };
}
