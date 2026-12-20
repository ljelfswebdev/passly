import { permitted } from "../billing/access.js";
import { complete, dayKey, reviewQueue } from "./progress.js";
import { examProgress, paperSkills } from "./mocks.js";
import { isJunior } from "./juniors.js";

const day = 86400000;
const percent = (correct, total) => (total ? Math.round((100 * correct) / total) : null);

function totals(rows) {
  const correct = rows.reduce((sum, a) => sum + (a.score?.correct || 0), 0);
  const total = rows.reduce((sum, a) => sum + (a.score?.total || 0), 0);
  return {
    sessions: rows.length,
    days: new Set(rows.map((a) => a.localDay)).size,
    correct,
    total,
    percent: percent(correct, total),
  };
}

export function weeklyReport(history, now, zone) {
  const today = dayKey(now, zone);
  const date = new Date(today + "T00:00Z");
  const monday = +date - ((date.getUTCDay() + 6) % 7) * day;
  const start = dayKey(monday, "UTC");
  const previous = dayKey(monday - 7 * day, "UTC");
  const rows = history.filter((a) => a.submitted && a.localDay >= previous && a.localDay <= today);
  return {
    current: totals(rows.filter((a) => a.localDay >= start)),
    prior: totals(rows.filter((a) => a.localDay < start)),
    start,
    today,
  };
}

// Use one score per activity. A combined paper stays a single category and
// unmarked self-assessment tasks never enter a percentage.
export function readiness(data, history, route) {
  const profile = data.profiles.find((p) => p.id === route);
  const papers = new Map(data.papers.map((paper) => [paper.id, paper]));
  const latest = new Map();
  for (const a of history) {
    if (a.route !== route || !a.submitted || a.usedHints || !a.score?.total) continue;
    if (!["paper", "diagnostic", "lesson", "focus", "offline"].includes(a.mode)) continue;
    const key = [a.mode, a.source, a.topic, a.stage, a.part].join("/");
    if (!latest.has(key) || latest.get(key).submitted < a.submitted) latest.set(key, a);
  }
  const groups = new Map();
  for (const a of latest.values()) {
    const paper = papers.get(a.source);
    if (a.mode === "paper" && !paper) continue;
    const skills = paper
      ? paperSkills(paper, profile).filter((key) => !["writing", "speaking"].includes(key))
      : [];
    const category = paper ? skills.join("/") : a.mode === "diagnostic" ? "diagnostic" : "grammar";
    if (!category) continue;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(a);
  }
  return Array.from(groups, ([category, rows]) => ({ category, ...totals(rows) })).sort(
    (a, b) => a.percent - b.percent || b.total - a.total,
  );
}

export function familySummary(data, history, user, now) {
  const rows = history.filter((a) => isJunior(a.route) && a.submitted);
  const route = isJunior(user.route) ? user.route : rows[0]?.route;
  if (!route) return null;
  const profile = data.profiles.find((p) => p.id === route);
  if (!profile) return null;
  const recent = rows.filter((a) => a.route === route);
  const topics = data.lessons.filter((t) => t.routes.includes(route) && permitted(t, user));
  const queue = reviewQueue(recent);
  const missed = queue.find((item) => topics.some((t) => t.id === item.topic));
  const next =
    topics.find((t) => t.id === missed?.topic) ||
    topics.find((t) => !recent.some((a) => a.topic === t.id)) ||
    topics[0];
  const activeDays = new Set(recent.map((a) => a.localDay)).size;
  const week = weeklyReport(recent, now, user.zone);
  return {
    title: profile.short,
    route,
    sessions: recent.length,
    activeDays,
    week: week.current,
    goal: user.goal,
    topics: new Set(recent.flatMap((a) => (a.topic ? [a.topic] : []))).size,
    next: next && { title: next.title.en, href: "/gramatica/" + next.slug + "#practica" },
  };
}

export function priorities(data, history, user, now) {
  const pending = reviewQueue(history).filter((r) => r.due <= now);
  const attempts = new Map(history.map((a) => [a._id, a]));
  const lessons = new Map(data.lessons.map((t) => [t.id, t]));
  const rows = [];
  for (const item of pending.sort((a, b) => b.count - a.count || a.due - b.due)) {
    const attempt = attempts.get(item.attempt);
    const topic = lessons.get(item.topic);
    if (!topic || !attempt || !permitted(attempt, user)) continue;
    if (user.route && user.route !== "unknown" && !topic.routes.includes(user.route)) continue;
    const diagnostic = ["diagnostic", "review"].includes(attempt.mode);
    if (!diagnostic && !permitted(topic, user)) continue;
    rows.push({
      ...item,
      title: topic.title.en,
      request:
        diagnostic && !permitted(topic, user)
          ? { mode: "review", attempt: item.attempt, question: item.id }
          : {
              mode: "retry",
              topic: topic.id,
              objective: item.objective,
              short: true,
              route: user.route,
            },
    });
  }
  return rows;
}

export function earnedCertificates(data, history) {
  const submitted = history.filter(
    (row) =>
      row.submitted &&
      row.score &&
      (row.score.total > row.score.blank || (row.score.review > 0 && row.openAnswered)),
  );
  const papers = submitted.filter((a) => a.mode === "paper");
  const awards = examProgress(data, papers).complete.map((exam) => ({
    kind: "modelo",
    id: exam.parts[0].id,
    title: exam.profile.short + " · " + exam.title,
    date: Math.max(
      ...exam.parts.map((part) =>
        Math.min(...papers.filter((a) => a.source === part.id).map((a) => a.submitted)),
      ),
    ),
  }));
  const lessons = Map.groupBy(
    submitted.filter((a) => a.mode === "lesson"),
    (a) => a.topic,
  );
  for (const topic of data.lessons) {
    const rows = lessons.get(topic.id);
    if (!rows || !complete(rows, topic.id)) continue;
    const ordered = rows.toSorted((a, b) => a.submitted - b.submitted);
    // Completion is monotonic. Locate the first completed run even after repeated practice.
    let low = 0;
    let high = ordered.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (complete(ordered.slice(0, middle + 1), topic.id)) high = middle;
      else low = middle + 1;
    }
    const date = ordered[low].submitted;
    awards.push({ kind: "tema", id: topic.id, title: topic.title.en, date });
  }
  return awards;
}
