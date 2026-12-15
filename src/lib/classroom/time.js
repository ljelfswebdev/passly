export const dateTime = (time) =>
  new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  }).format(time) + " (Madrid)";

export function elapsed(work) {
  const seconds = Math.round(((work.submitted || work.lastActive) - work.started) / 1000);
  return Math.floor(seconds / 60) + " min " + (seconds % 60) + " s";
}
