import { revision } from "../admin/catalogue.js";
import { permitted } from "../billing/access.js";
import { practiceSet } from "./practice-bank.js";
import { linkedBlock } from "./anchors.js";
import { openTask, check } from "./assessment.js";
import { practicePriorities, skillOf, unavailable } from "./challenges.js";

export function weakQuestion(a) {
  const groups = new Map();
  for (const q of a.questions) {
    if (openTask(q)) continue;
    const key = q.topicId ? q.objective : q.group;
    const record = groups.get(key) || { total: 0, miss: 0 };
    record.total++;
    if (!check(q, a.answers[q.id]) || a.assisted?.[q.id]) {
      record.miss++;
      record.question ??= q;
    }
    groups.set(key, record);
  }
  return (
    [...groups.values()].sort((a, b) => b.miss / b.total - a.miss / a.total || b.miss - a.miss)[0]
      ?.question || a.questions[0]
  );
}

export async function topicPractice(lesson, prior, history, settings) {
  const pack = await revision(lesson.hash);
  const target = weakQuestion(prior);
  const stage = prior.stage;
  const past = history.filter((a) => a.revision === lesson.hash);
  const seen = new Set(past.flatMap((a) => a.issued || []));
  const excluded = new Set(prior.questions.map((q) => q.prompt));
  const pool =
    pack.patterns && prior.format ? practiceSet(pack, prior.format, stage, past, settings) : [];
  pool.push(
    ...[...pack.questions, ...(pack.drills || [])].filter((q) => q.stage === stage && !openTask(q)),
  );
  const rank = (q) =>
    Number(seen.has(q.id)) * 100 +
    Number(excluded.has(q.prompt)) * 20 +
    Number(q.objective !== target.objective) * 5 +
    Number(q.type !== target.type);
  const selected = [];
  const prompts = new Set();
  for (const q of pool.sort((a, b) => rank(a) - rank(b))) {
    const key = JSON.stringify(q.groups || q.pairs || q.turns || q.prompt);
    if (prompts.has(key)) continue;
    prompts.add(key);
    selected.push({
      ...q,
      topicId: lesson.id,
      slug: lesson.slug,
      block: linkedBlock({ ...q, topicId: lesson.id }),
      hint: pack.topic.objectives?.[q.objective]?.es || pack.topic.summary,
    });
    if (selected.length === 3) break;
  }
  if (!selected.length) throw unavailable();
  return selected;
}

function section(q) {
  return q.group?.match(/(?:^|Part |· )(\d+)\b/i)?.[1];
}

export async function examPractice(prior, papers, user, history) {
  const source = papers.find((p) => p.id === prior.source);
  if (!source?.mock || prior.mode !== "paper") throw unavailable();
  const weak = weakQuestion(prior);
  const seen = new Set(history.map((a) => a.source));
  const rank = (p) =>
    Number(seen.has(p.id)) * 5 +
    Number(!weak.group?.includes(p.title)) * 2 +
    Number(p.access !== "free");
  const choices = papers
    .filter(
      (p) =>
        !p.mock &&
        !p.training &&
        !/^Dictado/i.test(p.title) &&
        p.component === source.component &&
        p.routes.includes(prior.route) &&
        permitted(p, user),
    )
    .sort((a, b) => rank(a) - rank(b));
  let best;
  for (const paper of choices.slice(0, 12)) {
    const pack = await revision(paper.hash);
    const candidates = [];
    for (const { audio, audioFrom, ...q } of pack.questions) {
      if (openTask(q) || Boolean(audio || audioFrom) !== Boolean(weak.hasAudio)) continue;
      if (audio || audioFrom) {
        q.hasAudio = true;
        q.trackId = audioFrom || q.id;
        q.transcript = pack.questions.find((t) => t.id === q.trackId)?.transcript;
      }
      const exact =
        (section(weak) && section(weak) === section(q)) ||
        weak.group?.toLowerCase().includes(q.group?.toLowerCase());
      const score =
        (exact ? 8 : 0) + (skillOf(q) === skillOf(weak) ? 4 : 0) + (weak.type === q.type ? 2 : 0);
      candidates.push({ q, score });
    }
    if (!candidates.length) continue;
    const high = Math.max(...candidates.map((row) => row.score));
    const questions = candidates
      .filter((row) => row.score === high)
      .slice(0, 3)
      .map((row) => row.q);
    const score = high + questions.length / 10 - Number(seen.has(paper.id));
    if (!best || score > best.score) best = { paper, questions, score };
    if (score >= 14 || (weak.hasAudio && score >= 6.3 && !section(weak))) break;
  }
  if (!best) throw unavailable();
  return best;
}

// The caller supplies the permitted catalogue scope. Never substitute an
// unrelated topic simply because it appears first in the catalogue.
export async function skillPractice(rounds, route, { lessons, papers }, allowed) {
  const { skills, seen, targets } = practicePriorities(rounds, route);
  const extra = [];
  const eligible = (item) => item.routes.includes(route) && allowed(item);
  if (skills.slice(0, 2).includes("grammar")) {
    const available = lessons.filter(eligible);
    const target = targets.find((item) => available.some((t) => t.id === item.topic));
    const lesson = available.find((t) => t.id === target?.topic);
    if (lesson) {
      const unit = await revision(lesson.hash);
      const candidates = [...unit.questions, ...(unit.drills || [])].filter(
        (q) => q.stage !== "selfTest" && !openTask(q),
      );
      const rank = (q) =>
        Number(seen.has(q.id)) * 16 +
        Number(q.objective !== target?.objective) * 4 +
        Number(q.stage !== (target?.stage || "easy"));
      for (const q of candidates
        .sort((a, b) => rank(a) - rank(b) || (seen.get(b.id) || 0) - (seen.get(a.id) || 0))
        .slice(0, 3)) {
        extra.push({ ...q, topicId: lesson.id, group: lesson.title.en });
      }
    }
  }
  if (skills.slice(0, 2).includes("listening")) {
    const clips = papers.filter(
      (p) => eligible(p) && p.hasAudio && !p.mock && !p.training && !/^Dictado/i.test(p.title),
    );
    const tracks = new Set();
    const fallback = [];
    for (const clip of clips) {
      const pack = await revision(clip.hash);
      for (const { audio, audioFrom, ...q } of pack.questions) {
        if ((!audio && !audioFrom) || openTask(q)) continue;
        const trackId = audioFrom || q.id;
        const item = {
          ...q,
          hasAudio: true,
          trackId,
          audioRevision: clip.hash,
          transcript: pack.questions.find((t) => t.id === trackId)?.transcript,
        };
        if (seen.has(q.id) || tracks.has(trackId)) fallback.push(item);
        else {
          extra.push(item);
          tracks.add(trackId);
        }
        if (tracks.size === 3) break;
      }
      if (tracks.size === 3) break;
    }
    extra.push(...fallback);
  }
  return extra;
}
