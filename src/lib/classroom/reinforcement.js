import { nextSeries } from "../learning/study.js";
import { latest } from "./work.js";

export function needsPractice(room, assignment, works) {
  return assignment.tasks
    .map((task) => {
      const finished = room.students
        .map((student) => latest(works, student.id, task.id, true))
        .filter(Boolean);
      const misses = finished.filter(
        (w) => w.wrong?.length || w.score?.incorrect || w.score?.blank,
      );
      const errors = new Map();
      for (const work of misses) {
        for (const index of work.wrong || []) errors.set(index, (errors.get(index) || 0) + 1);
      }
      const hardest = Array.from(errors)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
      return { task, missed: misses.length, total: finished.length, hardest };
    })
    .filter((row) => row.missed)
    .sort((a, b) => b.missed - a.missed || b.missed / b.total - a.missed / a.total);
}

export function reuseTasks(row, data) {
  const tasks = [];
  for (const t of row.tasks) {
    const source = (t.kind === "paper" ? data.papers : data.lessons).find((p) => p.id === t.source);
    if (!source || source.hash !== t.hash) return null;
    tasks.push({
      id: t.source,
      title: t.title,
      count: t.count,
      hash: t.hash,
      stage: t.stage,
      format: t.format,
      round: t.round,
    });
  }
  return tasks;
}

export function paperFollowUp(task, assignment, data) {
  const source = data.papers.find((p) => p.id === task.source);
  if (!source) return null;
  const other = nextSeries(
    source,
    data.papers.filter((p) => !assignment.tasks.some((t) => t.source === p.id)),
  );
  return other ? { id: other.id, title: other.title, count: other.count } : null;
}
