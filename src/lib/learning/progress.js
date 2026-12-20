import { stageList } from "./constants.js";
export function dayKey(time, zone = "Europe/Madrid") {
  return new Date(time).toLocaleDateString("sv-SE", { timeZone: zone });
}
export function stageResult(history, topic, stage) {
  const rows = history.filter(
    (a) => a.submitted && a.topic === topic && a.stage === stage && a.mode === "lesson",
  );
  const runs = new Map();
  for (const row of rows) {
    const key = row.run;
    if (!runs.has(key)) runs.set(key, new Map());
    runs.get(key).set(row.part, row);
  }
  const scores = [];
  for (const run of runs.values()) {
    if (run.get(0)?.score.total === 10 || (run.size === 2 && stage !== "selfTest")) {
      const parts = [...run.values()];
      scores.push({
        total: parts.reduce((s, a) => s + a.score.total, 0),
        correct: parts.reduce((s, a) => s + a.score.correct, 0),
        time: Math.max(...parts.map((a) => a.submitted)),
        assisted: parts.some((a) => a.usedHints),
      });
    }
  }
  const latest = scores.sort((a, b) => b.time - a.time)[0];
  return {
    done: !!latest,
    latest,
    best: scores.sort((a, b) => b.correct - a.correct)[0],
    attempts: rows.length,
  };
}
export const complete = (history, id) => stageList.every((s) => stageResult(history, id, s).done);
export function reviewQueue(history) {
  const queue = new Map();
  for (const a of history.filter((a) => a.submitted).sort((a, b) => a.submitted - b.submitted)) {
    const needsReview = (r) => r.correct === false || (r.skill === "grammar" && r.helped);
    const missed = new Set(a.results.filter(needsReview).map((r) => r.key));
    const processed = new Set();
    for (const item of a.results) {
      const prior = queue.get(item.key);
      if (needsReview(item)) {
        queue.set(item.key, {
          ...item,
          count: (prior?.count || 0) + 1,
          interval: 0,
          due: a.submitted + (item.helped && item.correct ? 86400000 : 0),
          attempt: a._id,
        });
      } else if (
        prior &&
        item.correct &&
        !a.usedHints &&
        !(item.skill === "grammar" && item.id === prior.id) &&
        !missed.has(item.key) &&
        !processed.has(item.key) &&
        prior.due <= a.submitted
      ) {
        processed.add(item.key);
        if (prior.interval >= 3) queue.delete(item.key);
        else
          queue.set(item.key, {
            ...prior,
            interval: prior.interval + 1,
            due: a.submitted + [1, 3, 7][prior.interval] * 86400000,
          });
      }
    }
  }
  return [...queue.values()].sort((a, b) => a.due - b.due || b.count - a.count);
}
export function comparable(history) {
  const rows = history.filter((a) => a.submitted && a.score?.total && !a.usedHints);
  const latest = rows[0];
  return rows
    .filter(
      (a) =>
        a.mode === latest.mode &&
        a.route === latest.route &&
        a.source === latest.source &&
        a.stage === latest.stage &&
        a.revision === latest.revision &&
        a.practice === latest.practice &&
        a.timed === latest.timed,
    )
    .slice(0, 10)
    .reverse();
}
