import { permitted } from "../billing/access.js";
import { reviewQueue, dayKey } from "./progress.js";
import { paperSkills } from "./mocks.js";

export function nextSeries(source, papers, seen = new Set()) {
  const pool = papers.filter(
    (p) => p.id !== source.id && !p.mock && p.routes[0] === source.routes[0],
  );
  const skills = paperSkills(source, null);
  function priority(item) {
    if (source.deck && item.deck === source.deck) return 0;
    if (source.training && ["vocabulary", "dictation", "recall"].includes(source.training))
      return item.training === source.training ? 2 : 10;
    if (source.training && item.training === source.training) return 1;
    if (source.hasAudio)
      return item.training === "conversation"
        ? 2
        : item.hasAudio && item.training !== "dictation"
          ? 3
          : 10;
    if (!item.training && item.component === source.component) {
      if (item.title.split(" · ")[0] === source.title.split(" · ")[0]) return 1;
      if (skills[0] && paperSkills(item, null)[0] === skills[0]) return 2;
      return 3;
    }
    return 10;
  }
  const rank = (p) => priority(p) + (seen.has(p.id) ? 4 : 0);
  return pool.filter((p) => priority(p) < 10).sort((a, b) => rank(a) - rank(b))[0];
}
export function studyPlan(data, user, history, now, budget) {
  const c = data.settings.studio;
  const route =
    data.profiles.find((p) => p.id === user.route) ||
    data.profiles.find(
      (p) => p.id === history.find((a) => a.route && a.route !== "unknown")?.route,
    );
  if (!route) return [];
  const allowed = (item) => item.routes.includes(route.id) && permitted(item, user);
  const papers = data.papers.filter(allowed);
  const lessons = data.lessons.filter(allowed);
  const done = history.filter((a) => a.submitted && a.route === route.id);
  const seen = new Set(done.map((a) => a.source));
  const soon =
    user.examDate &&
    Date.parse(user.examDate) >= Date.parse(dayKey(now, user.zone)) &&
    Date.parse(user.examDate) - now < 7 * 86400000;
  const rows = [];
  let remaining = budget;
  function add(source, title, reason, minutes, request) {
    if (!request || remaining < minutes || rows.some((t) => t.source === source)) return;
    rows.push({ source, title, reason, minutes, request });
    remaining -= minutes;
  }
  function include(paper, reason) {
    if (!paper) return;
    add(paper.id, paper.title, reason, paper.minutes, { mode: "paper", slug: paper.slug });
  }
  const pending = reviewQueue(history).filter((r) => r.due <= now);
  const card = pending.find((r) => r.deck && papers.some((p) => p.deck === r.deck));
  if (card)
    include(
      papers
        .filter((p) => p.deck === card.deck && p.id !== card.source)
        .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)))[0],
      c.due,
    );
  const due = pending.find((r) => lessons.some((l) => l.id === r.topic));
  const topic = lessons.find((l) => l.id === due?.topic);
  if (topic)
    add(topic.id, topic.title.en, c.due, 5, {
      mode: "retry",
      topic: topic.id,
      objective: due.objective,
      route: route.id,
    });
  const errors = done
    .slice(0, 12)
    .filter((a) => a.mode === "paper" && a.score?.incorrect + a.score?.blank > 0)
    .sort((a, b) => a.score.correct / a.score.total - b.score.correct / b.score.total);
  const unseen = papers.filter((p) => !seen.has(p.id) && !p.mock);
  for (const a of errors) {
    const source = papers.find((p) => p.id === a.source);
    if (!source) continue;
    const next = nextSeries(
      source,
      papers.filter((p) => p.minutes <= remaining),
      seen,
    );
    if (next) {
      include(next, c.weak);
      break;
    }
  }
  const offset = Math.floor(now / 86400000);
  if (soon)
    include(
      unseen.find((p) => !p.training && p.minutes <= remaining),
      c.soon,
    );
  if (user.studySkill) {
    const selected = unseen.filter(
      (p) => paperSkills(p, route).includes(user.studySkill) && p.minutes <= remaining,
    );
    const skillNames = data.settings.listings.mocks;
    const label = {
      reading: skillNames.skillReading,
      writing: skillNames.skillWriting,
      listening: skillNames.skillListening,
      speaking: skillNames.skillSpeaking,
      "use-of-english": skillNames.skillUse,
      vocabulary: c.vocabulary,
    }[user.studySkill];
    if (selected.length) include(selected[offset % selected.length], label);
  }
  const pool = unseen.filter((p) => p.training && p.minutes <= 5);
  const used = new Set();
  for (let i = 0; i < pool.length && remaining >= 5; i++) {
    const item = pool[(offset + i) % pool.length];
    if (used.has(item.training) || rows.some((row) => row.source === item.id)) continue;
    include(item, c.fresh);
    used.add(item.training);
  }
  if (remaining >= 5 && lessons.length)
    add("quick", data.settings.listings.practice.title, c.practice, 5, {
      mode: "quick",
      route: route.id,
    });
  for (const p of unseen) {
    if (remaining < 5) break;
    if (!p.training && p.minutes <= remaining) include(p, c.fresh);
  }
  for (const p of pool) {
    if (remaining < 5) break;
    include(p, c.fresh);
  }
  return rows;
}
