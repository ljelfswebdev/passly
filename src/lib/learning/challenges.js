import { createHash } from "node:crypto";
import { mysteryWeek } from "./mysteries.js";
import { examLevels } from "./challenge-fields.js";
import { RequestError } from "../request-error.js";
import { check, openTask } from "./assessment.js";

export const unavailable = () => new RequestError("Ejercicio no disponible.", 404);

export function weeklyChallenge(pack, route, now, zone) {
  const list = Object.hasOwn(examLevels, route) && pack?.levels[route];
  if (!list?.length) return null;
  const { week, number } = mysteryWeek(now, zone);
  const index = number % list.length;
  return { week, index, entry: list[index] };
}

export function challengeId(owner, route, week, path) {
  return createHash("sha256")
    .update(JSON.stringify(["challenge", owner, route, week, path]))
    .digest("hex")
    .slice(0, 32);
}

export function skillOf(q) {
  if (q.trainingSkill) return q.trainingSkill;
  if (openTask(q)) return q.type;
  if (q.hasAudio) return "listening";
  if (q.topicId) return "grammar";
  return /cloze|transformation|formation|vocabulario|texto abierto|use of english/i.test(
    q.group || "",
  )
    ? "language"
    : "read";
}

export function learningEvidence(q, answers, assisted) {
  return {
    id: q.id,
    skill: skillOf(q),
    objective: q.objective,
    topic: q.topicId,
    correct: check(q, answers[q.id]),
    helped: !!assisted?.[q.id],
  };
}

function bank(entry, route, index, copy) {
  const key = route + "-mission-" + index;
  const options = entry.choices.split("|").map((text, n) => ({ id: String(n), text: text.trim() }));
  return [
    {
      id: key + "-read",
      trainingSkill: "read",
      group: copy.read,
      type: "single",
      passage: entry.passage,
      prompt: entry.prompt,
      options,
      answer: options.find((o) => o.text === entry.answer).id,
      feedback: { es: entry.why, en: entry.answer },
    },
    {
      id: key + "-language",
      trainingSkill: "language",
      group: copy.language,
      type: "gap",
      prompt: entry.gap,
      accepted: entry.accepted.split("|").map((s) => s.trim()),
      ignorePunctuation: true,
      feedback: { es: entry.explain, en: entry.accepted.split("|")[0] },
    },
  ];
}

function priorSkill(item) {
  if (item.skill) return item.skill;
  if (item.topic) return "grammar";
  if (/listening|dictado|comprensión oral/i.test(item.label)) return "listening";
  return item.label ? skillOf({ group: item.label }) : null;
}

export function practicePriorities(history, route) {
  const recent = history
    .filter((a) => a.route === route && a.submitted && !a.team && !a.rehearsal)
    .sort((a, b) => b.submitted - a.submitted);
  const seen = new Map();
  const skills = new Map();
  const topics = new Map();
  // A long paper shouldn't outweigh several later sessions. Score each skill
  // once per sitting, then give recent independent work the most weight.
  function record(map, key, item, age) {
    if (!map.has(key)) map.set(key, { score: 0, rounds: 0, age: -1 });
    const entry = map.get(key);
    if (entry.age !== age) {
      entry.weight = Math.pow(0.5, entry.rounds++) / (1 + age / 4);
      entry.age = age;
      entry.total = 0;
      entry.points = 0;
    }
    if (entry.total) entry.score -= (entry.weight * entry.points) / entry.total;
    entry.total++;
    entry.points += item.correct === false ? 1 : item.helped ? 0.65 : -0.33;
    entry.score += (entry.weight * entry.points) / entry.total;
    if (item.correct === false || item.helped) entry.target ??= item;
  }
  for (const [age, round] of recent.entries()) {
    for (const item of round.results || []) {
      const repeat = seen.has(item.id);
      if (!repeat) seen.set(item.id, age);
      if (age >= 16 || item.correct == null || item.open) continue;
      const skill = priorSkill(item);
      if (!skill) continue;
      record(skills, skill, item, age);
      if (item.topic && skill === "grammar") {
        record(topics, JSON.stringify([item.topic, item.objective]), item, age);
      }
    }
  }
  const ranked = (map) =>
    [...map].filter(([, e]) => e.score > 0 && e.target).sort(([, a], [, b]) => b.score - a.score);
  const targets = ranked(topics).map(([, e]) => e.target);
  const ordered = ranked(skills).map(([key]) => key);
  if (targets.length && !ordered.includes("grammar")) ordered.push("grammar");
  return { skills: ordered, seen, targets };
}

export function challengeRound(pack, route, index, path, history, extra = [], count) {
  const list = pack.levels[route];
  const episode = list?.[index];
  if (!episode || !["writing", "speaking", "boost"].includes(path)) throw unavailable();
  const copy = pack.labels;
  const { skills, seen } = practicePriorities(history, route);
  const boost = path === "boost";
  const size = boost ? 3 : count ? count - (episode.proof ? 4 : 3) : 2;
  const options = Array.from(
    { length: list.length },
    (_, i) => (index + list.length - i - 1) % list.length,
  ).flatMap((n) => (n === index && !boost ? [] : bank(list[n], route, n, copy)));
  options.unshift(...extra);
  const available = skills.filter((skill) => options.some((q) => skillOf(q) === skill));
  const defaults = index % 2 ? ["language", "read"] : ["read", "language"];
  const selected = [];
  for (let i = 0; i < size; i++) {
    const target = available.length ? available[i % available.length] : defaults[i % 2];
    const remaining = options.filter((q) => !selected.some((prev) => prev.id === q.id));
    const matching = remaining.filter((q) => skillOf(q) === target);
    // Keep practising the weak skill even if every item has been seen.
    // Prefer the oldest exposure when the fresh bank runs out.
    const pool = matching.length ? matching : remaining;
    const age = (q) => seen.get(q.id) ?? Number.MAX_SAFE_INTEGER;
    const next = pool.sort((a, b) => age(b) - age(a))[0];
    if (!next) throw unavailable();
    selected.push({ ...next, checkpoint: true });
  }
  if (boost) return selected;
  const output = {
    id: route + "-mission-" + index + "-" + path,
    type: path,
    group: path === "writing" ? copy.write : copy.speak,
    prompt: [episode.task, path === "writing" ? episode.writingGuide : episode.speakingGuide]
      .filter(Boolean)
      .join("\n\n"),
    passage: episode.passage,
    model: path === "writing" ? episode.writingModel || episode.model : episode.model,
    twist: episode.twist,
    feedback: { es: copy.intro, en: "" },
    checklist: [copy.clarity, copy.evidence, copy.tone],
    outcome: episode.outcome,
  };
  const tasks = bank(episode, route, index, copy);
  if (episode.proof) {
    const options = episode.proof.split("|").map((text, n) => ({ id: String(n), text }));
    tasks.splice(1, 0, {
      id: route + "-proof-" + index,
      type: "single",
      trainingSkill: "read",
      group: copy.read,
      passage: episode.passage,
      prompt: episode.prompt + " " + copy.proofPrompt,
      options,
      answer: "0",
      feedback: { es: episode.why, en: options[0].text },
    });
  }
  return [...tasks, ...selected, output];
}
