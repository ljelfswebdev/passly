import { dayKey, reviewQueue } from "./progress.js";
import { formats } from "./exercises.js";
const DAY = 86400000;
export function studyWeek(history, user, now) {
  const done = history.filter((a) => a.submitted).sort((a, b) => b.submitted - a.submitted);
  const today = dayKey(now, user.zone);
  const midnight = Date.parse(today + "T00:00Z");
  const monday = midnight - ((new Date(midnight).getUTCDay() + 6) % 7) * DAY;
  const dates = new Set(done.map((a) => a.localDay));
  let streak = 0;
  let cursor = midnight - (dates.has(today) ? 0 : DAY);
  while (dates.has(dayKey(cursor, "UTC"))) {
    streak++;
    cursor -= DAY;
  }
  const review = reviewQueue(done);
  const due = review.filter((r) => r.due <= now).length;
  const days = ["L", "M", "X", "J", "V", "S", "D"].map((label, i) => {
    const key = dayKey(monday + i * DAY, "UTC");
    const rows = done.filter((a) => a.localDay === key);
    const format = ["translation", "pairs", "arrange", "sort", "correction", "dialogue", "gap"][i];
    return {
      label,
      key,
      full: new Date(key + "T12:00Z").toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }),
      title: formats[format],
      format,
      count: rows.length,
      results: rows.slice(0, 3).map((a) => ({
        href: "/resultados/" + a._id,
        title: a.title,
        correct: a.score.correct,
        total: a.score.total,
      })),
    };
  });
  return {
    today,
    days,
    streak,
    due,
    active: days.filter((d) => d.count).length,
    sessions: days.reduce((s, d) => s + d.count, 0),
  };
}
