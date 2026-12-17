export const normalizeQuery = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
// Keep the filter tied to the catalogue tier displayed on each card.
export function filterTopics(topics, { text, only }, plus) {
  return topics.filter(
    (t) =>
      (!only || (!t.locked && t.access === (plus ? "plus" : "free"))) &&
      normalizeQuery(t.title.es + " " + t.title.en).includes(text),
  );
}
