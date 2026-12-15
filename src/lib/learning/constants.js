export const stages = {
  easy: "Fácil",
  medium: "Medio",
  hard: "Difícil",
  selfTest: "Ponte a prueba",
};
export const stageList = Object.keys(stages);
export const preferences = { es: "Español", en: "English", both: "En paralelo" };
export const price = "2,99 €";
export function routeName(id, profiles = []) {
  return profiles.find((r) => r.id === id)?.title || "Inglés";
}
export const fmt = (date, zone = "Europe/Madrid") =>
  new Intl.DateTimeFormat("es-ES", {
    timeZone: zone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
export const score = (s) =>
  s?.total
    ? `${s.correct}/${s.total} · ${Math.round((s.correct / s.total) * 100)} %`
    : "Sin puntuación";
export const personalMenu = {
  "": "Resumen",
  progreso: "Mi progreso",
  ejercicios: "Ejercicios",
  simulacros: "Simulacros",
  errores: "Mis errores",
  guardados: "Guardados",
  suscripcion: "Suscripción",
  perfil: "Perfil",
};
export const sectionLink = (id) => "/mi-cuenta" + (id ? "/" + id : "");
export function safeNext(path, fallback = "/mi-cuenta") {
  return typeof path === "string" &&
    /^\/[a-z0-9/-]*(?:\?[^#]*)?(?:#.*)?$/i.test(path) &&
    !path.startsWith("//") &&
    !/[\\\s]/.test(path)
    ? path
    : fallback;
}
