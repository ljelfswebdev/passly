export const categories = {
  estudio: "Plan de estudio",
  gramatica: "Gramática",
  vocabulario: "Vocabulario",
  examen: "Técnicas de examen",
};
export const certificates = {
  general: "Inglés",
  cambridge: "Cambridge English",
  a2: "A2 Key",
  b1: "B1 Preliminary",
  b2: "B2 First",
  c1: "C1 Advanced",
};
export const artwork = {
  planner: "Calendario",
  speech: "Conversación",
  notebook: "Cuaderno",
  timer: "Cronómetro",
  cards: "Tarjetas",
  audio: "Auriculares",
  reading: "Lectura",
  mail: "Correo",
  map: "Mapa",
};
export function fold(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}
export function slugify(title) {
  return fold(title)
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 90)
    .replace(/^-+|-+$/g, "");
}
export function minutes(body) {
  return Math.max(1, Math.ceil(body.trim().split(/\s+/).length / 200));
}
export function matches(post, query) {
  const words = fold(query).split(/\s+/);
  if (!words[0]) return true;
  const haystack = fold(
    [
      post.title,
      post.excerpt,
      post.author,
      post.body,
      categories[post.category],
      certificates[post.exam],
    ].join(" "),
  );
  return words.every((w) => haystack.includes(w));
}
export function status(post, now) {
  if (post.state !== "release") return post.state;
  return post.releaseAt > now ? "scheduled" : "published";
}
export function articleDate(timestamp, lang = "es", includeTime = false) {
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(timestamp);
}

const madrid = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function madridInput(timestamp) {
  const p = Object.fromEntries(
    madrid.formatToParts(timestamp).map(({ type, value }) => [type, value]),
  );
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}
// Check both Madrid offsets by round-tripping the wall time, including the clock-change Sundays.
export function fromMadrid(value) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const raw = Date.parse(value + ":00Z");
  if (!Number.isFinite(raw)) return null;
  const matches = [raw - 3600000, raw - 7200000].filter((t) => madridInput(t) === value);
  return matches.length === 1 ? matches[0] : null;
}
export const pageSize = 6;
export function filteredPosts(posts, params) {
  const current = (key, options) =>
    typeof params[key] === "string" && Object.hasOwn(options, params[key]) ? params[key] : "";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const tema = current("tema", categories),
    examen = current("examen", certificates);
  const orden = params.orden === "antiguos" ? "antiguos" : "recientes";
  const results = posts.filter(
    (post) =>
      (!tema || post.category === tema) && (!examen || post.exam === examen) && matches(post, q),
  );
  results.sort(
    (a, b) =>
      (orden === "antiguos" ? 1 : -1) * (a.releaseAt - b.releaseAt) || a._id.localeCompare(b._id),
  );
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.pagina)) || 1));
  return {
    q,
    tema,
    examen,
    orden,
    page,
    pages,
    total: results.length,
    posts: results.slice((page - 1) * pageSize, page * pageSize),
  };
}
