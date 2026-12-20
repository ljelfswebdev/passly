import { inGrid } from "./juniors.js";
export const formats = {
  translation: "Traduce al inglés",
  pairs: "Une las parejas",
  arrange: "Ordena la frase",
  correction: "Corrige el error",
  dialogue: "Reconstruye el diálogo",
  sort: "Clasifica las tarjetas",
  gap: "Completa el hueco",
  single: "Elige una opción",
};
// Picture and memory games also store a single choice. Keep them separate
// from the grammar picker unless the pupil explicitly chose that activity.
export function matchesFormat(question, format, activity = undefined) {
  if (question.type !== format) return false;
  if (activity) return question.play?.kind === activity;
  return format !== "single" || !question.play || question.play.kind === "voice";
}

export const instructionSummary = (text) => text.split(/(?<=[.!?])\s/)[0];
export const promptLang = (q) =>
  ["translation", "pairs", "arrange", "dialogue", "sort"].includes(q.type) ? "es" : "en";
export const tilesFor = (text) =>
  text
    .trim()
    .replace(/[.?!]+$/, "")
    .split(/\s+/);
export const pairChoices = (q, value) => (value ? value.split("") : Array(q.left.length).fill("-"));
export const wordChoices = (value) => (value ? value.split(",").map(Number) : []);
export function validSelection(q, value) {
  if (!value) return true;
  if (q.play?.kind === "hunt") return /^[A-Z]{1,10}$/.test(value) && inGrid(q.play.grid, value);
  if (q.type === "sort")
    return value.length === q.cards.length && /^[01-]+$/.test(value) && /[01]/.test(value);
  if (q.replacements) {
    const r = repair(value);
    return (
      !!r &&
      r.start >= 0 &&
      r.end >= r.start &&
      r.end < tilesFor(q.prompt).length &&
      r.end - r.start < 4 &&
      r.text.length <= 120
    );
  }
  if (q.type === "pairs") {
    const ids = value.replaceAll("-", "").split("");
    return (
      value.length === q.left.length &&
      ids.length > 0 &&
      new Set(ids).size === ids.length &&
      ids.every((i) => /^[0-9]$/.test(i) && Number(i) < q.right.length)
    );
  }
  if (q.type === "arrange" || q.type === "dialogue") {
    const indices = wordChoices(value);
    return (
      indices.length <= (q.slots ?? q.tiles.length) &&
      indices.join(",") === value &&
      new Set(indices).size === indices.length &&
      indices.every((i) => Number.isInteger(i) && i >= 0 && i < q.tiles.length)
    );
  }
  return true;
}
export function wordCount(value) {
  return value?.match(/[\p{L}\p{N}]+(?:['’\u002d][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
export function answered(q, value) {
  if (!value?.trim()) return false;
  if (q.play?.kind === "write" && q.minimum) return wordCount(value) >= q.minimum;
  if (q.replacements) return !!repair(value)?.text.trim();
  if (q.type === "pairs" || q.type === "sort") return !value.includes("-");
  if (q.type === "arrange" || q.type === "dialogue")
    return wordChoices(value).length === (q.slots ?? q.tiles.length);
  return true;
}
export function pairReview(q, value) {
  const chosen = pairChoices(q, value);
  return q.left.map((es, i) => {
    const given = q.right[chosen[i]] || "";
    const answer = q.pairs.find((p) => p.es === es).en;
    return { es, given, answer, correct: given === answer };
  });
}
export function arranged(q, value) {
  return wordChoices(value)
    .map((i) => q.tiles[i])
    .join(q.type === "dialogue" ? "\n" : " ");
}

export function repair(value) {
  const match = /^(\d{1,3}):(\d{1,3}):(.*)$/u.exec(value || "");
  return match ? { start: +match[1], end: +match[2], text: match[3] } : null;
}
export function repaired(q, value) {
  const r = repair(value);
  if (!r?.text.trim()) return "";
  const words = tilesFor(q.prompt);
  const punctuation = words[r.end]?.match(/[.,!?]+$/u)?.[0] || "";
  const text = r.text.trim();
  words.splice(r.start, r.end - r.start + 1, text + (/[.,!?]$/.test(text) ? "" : punctuation));
  return words.join(" ") + (q.prompt.match(/[?!\.]$/)?.[0] || "");
}
export function sortReview(q, value = "") {
  return q.cards.map((es, i) => {
    const given = q.labels[value[i]] || "";
    const answer = q.groups.find((g) => g.items.includes(es)).label;
    return { es, given, answer, correct: answer === given };
  });
}
export function insertTile(used, id, at, limit) {
  const next = used.filter((i) => i !== id);
  if (at === null) return next;
  if (next.length >= limit && at >= limit) return used;
  next.splice(at, next.length >= limit ? 1 : 0, id);
  return next;
}

// The bundled illustration predates per-question alt text.
export const questionImageAlt = (q) =>
  q.imageAlt ??
  (q.image === "/historia.webp"
    ? "Tres escenas en el parque. Una ciclista da un paseo, descubre un pinchazo y recibe ayuda para inflar la rueda."
    : "");
