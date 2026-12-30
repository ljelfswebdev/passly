import { formats, instructionSummary, tilesFor } from "./exercises.js";
import { RequestError } from "../request-error.js";

export const difficulties = ["easy", "medium", "hard"];
export const sessionLength = 10;
const pad = (s) => s.trim().replace(/^./u, (c) => c.toUpperCase());
const key = (s) =>
  s
    .toLocaleLowerCase("en-GB")
    .replace(/[.!?,‘’']/gu, "")
    .replace(/\s+/g, " ")
    .trim();

export function sentence(pattern, i, variant = 0) {
  const [spanish, english] = variant ? pattern.variants[variant - 1] : [pattern.es, pattern.frame];
  const [es, en] = pattern.terms[i],
    [target, bad, other] = pattern.forms;
  const prompt = pad(
    spanish
      .replaceAll("@", es)
      .replace(/\ba el /g, "al ")
      .replace(/\bde el /g, "del "),
  );
  const frame = pad(english.replaceAll("@", en));
  const correct = pad(frame.replace("___", target));
  const wrong = pad(frame.replace("___", bad));
  return {
    es: prompt,
    alternatives: variant ? [] : (pattern.alternatives || []).map((a) => a.replaceAll("@", en)),
    en: correct,
    frame,
    wrong,
    target,
    bad,
    other,
    lead: pattern.lead,
    reply: pattern.reply,
    objective: pattern.objective,
  };
}

const spelling = [
  [/\btravelling\b/g, "traveling"],
  [/\btravelled\b/g, "traveled"],
  [/\bcolour\b/g, "color"],
  [/\bcentre\b/g, "center"],
  [/\bneighbour(s?)\b/g, "neighbor$1"],
  [/\bfavourite\b/g, "favorite"],
  [/\bfilm\b/g, "movie"],
  [/\bflat\b/g, "apartment"],
  [/\bphone\b/g, "mobile phone"],
  [/\bmum\b/g, "mom"],
  [/\bmaths\b/g, "math"],
  [/\bfootball\b/g, "soccer"],
  [/\bshop\b/g, "store"],
  [/\bautumn\b/g, "fall"],
  [/\b(bike)\b/g, "bicycle"],
  [/\bcafé\b/g, "cafe"],
  [/\byoghurt\b/g, "yogurt"],
];
export function alternatives(line) {
  const out = new Set([line]);
  for (const [from, to] of spelling) for (const a of [...out]) out.add(a.replace(from, to));
  for (const a of [...out]) {
    const time = a.match(
      /^(.+?) (yesterday|last (?:week|night|month|year|Tuesday|Friday|Sunday)|tomorrow|today|this (?:week|month|afternoon)|every (?:day|year|morning)|next week)\.$/,
    );
    if (time && !a.includes(",") && !a.includes(" and ") && !a.includes(" when "))
      out.add(pad(time[2]) + ", " + time[1] + ".");
    if (/^I am (?:at|in) the /.test(a))
      out.add(
        a.replace(/^I am (at|in) the /, (_, p) => "I am " + (p === "in" ? "at" : "in") + " the "),
      );
    if (/^I have lived here since /.test(a)) out.add(a.replace("lived", "been living"));
    if (/^She has lived here since /.test(a)) out.add(a.replace("lived", "been living"));
    if (/^I have worked here since /.test(a)) out.add(a.replace("worked", "been working"));
    if (/^.+ has got /.test(a)) out.add(a.replace("has got", "has"));
    if (/^Have they got /.test(a)) out.add(a.replace("Have they got", "Do they have"));
    if (/^.+ have got /.test(a)) out.add(a.replace("have got", "have"));
    if (/^Can I use /.test(a))
      for (const modal of ["May", "Could"]) out.add(a.replace("Can", modal));
    if (/^Why can .+ not come/.test(a))
      out.add(a.replace(/^Why can (.+) not come/, "Why can't $1 come"));
    if (/^Does she have /.test(a)) out.add(a.replace("Does she have", "Has she got"));
  }
  return [...out];
}
// Each pattern has 16 contexts x 10 terms. Reserve 80 positions for the
// main sentences and disjoint ranges for the extra cards and distractors.
// The chronological order is easy, medium, hard, easy, etc. Across the
// ten rounds the extra cards per format total 29, 39 and 9 respectively.
const extraSlots = { pairs: [80, 2], sort: [109, 3], dialogue: [148, 0] };
export function practiceSentence(pack, type, series, row, card = 0) {
  const pattern = pack.patterns[row % sessionLength];
  const kind = Object.keys(formats).indexOf(type);
  let slot = kind * 10 + ((series + kind) % 10);
  if (card) {
    const [start, minimum] = extraSlots[type];
    const level = series % difficulties.length;
    const earlier = Math.floor(series / 3) * 3 + (level * (level - 1)) / 2;
    slot = start + minimum * series + earlier + card - 1;
  }
  // Permute both axes, retaining a one-to-one mapping to the underlying pair.
  const n = row % sessionLength;
  const term = (slot + n * 3 + 9) % 10;
  // Use the shorter base form for half of the introductory questions.
  const shift = (n + (slot % 10)) % 2 ? 0 : n * 3 + 1;
  const variant = pattern.variants
    ? ((Math.floor(slot / 10) - (slot % 10)) * 3 + shift + 32) % 16
    : 0;
  return sentence(pattern, term, variant);
}
// The same Spanish preference prompt can introduce either English construction.
// Only free translations allow the alternative. A gap or tile tray fixes the form.
function translationAnswers(sentence) {
  const { en, es, target } = sentence;
  const answers = new Set([...alternatives(en), ...sentence.alternatives]);
  if (es.includes(" preferirían ")) {
    if (target === "rather" && en.includes(" would rather "))
      answers.add(en.replace(" would rather ", " would prefer to "));
    if (target === "prefer" && en.includes(" would prefer to "))
      answers.add(en.replace(" would prefer to ", " would rather "));
  }
  return [...answers];
}

export function practiceRound(pack, type, stage, round, { dialogue, instructions }) {
  const level = difficulties.indexOf(stage);
  if (
    level < 0 ||
    !Object.hasOwn(formats, type) ||
    !pack.patterns ||
    !Number.isInteger(round) ||
    round < 0 ||
    round >= roundCount(stage)
  )
    throw new RequestError("Práctica no disponible.", 404);
  const index = level + round * difficulties.length;
  const at = (n, k = 0) => practiceSentence(pack, type, index, n, k);
  return pack.patterns.map((pattern, n) => {
    const s = at(n);
    const { objective, es, en, frame, wrong, target, bad, other } = s;
    const q = {
      id: pack.topic.id + "-practice-" + type + "-" + n + "-" + index,
      type,
      stage,
      objective,
      prompt: es,
      feedback: {
        es: pack.topic.summary || pack.topic.objectives[objective].es,
        en,
      },
    };
    const foils = [bad, other];
    switch (type) {
      case "translation":
        return {
          ...q,
          accepted: translationAnswers(s),
        };
      case "arrange": {
        const words = tilesFor(en);
        const decoys = [
          ...new Set(
            [...foils.flatMap(tilesFor).map(key), "does", "was", "at", "is", "of", "the"].filter(
              (w) => !words.some((x) => key(x) === key(w)),
            ),
          ),
        ].slice(0, level + 1);
        const accepted = [en];
        // Only accept editorial alternatives a student can build from this tile tray.
        for (const answer of s.alternatives) {
          const tokens = tilesFor(answer);
          if (tokens.length !== words.length || accepted.includes(answer)) continue;
          const pool = [...words, ...decoys].map((w) => w.toLowerCase());
          const extra = [];
          for (const word of tokens) {
            const i = pool.indexOf(word.toLowerCase());
            if (i < 0) extra.push(word);
            else pool.splice(i, 1);
          }
          const tray = [...decoys, ...extra];
          if (tray.length > 5 || new Set(tray.map(key)).size !== tray.length) continue;
          decoys.push(...extra);
          accepted.push(answer);
        }
        return { ...q, accepted, decoys };
      }
      case "correction":
        return {
          ...q,
          prompt: wrong,
          replacements: [target, other, ...(level > 0 ? [bad] : [])],
          accepted: [en],
        };
      case "gap":
        return {
          ...q,
          prompt: frame + " (" + es + ")",
          accepted: [target],
          ignorePunctuation: true,
        };
      case "single":
        return {
          ...q,
          prompt: frame + " (" + es + ")",
          options: [target, ...foils].map((text, i) => ({ id: "abc"[i], text })),
          answer: "a",
        };
      case "dialogue": {
        const last = s.reply || (en.endsWith("?") ? dialogue.answers[n] : dialogue.responses[n]);
        const turns = [s.lead, en, last];
        const decoys = [wrong, ...Array.from({ length: level }, (_, i) => at(n + i + 1, i + 1).en)];
        return {
          ...q,
          prompt: instructionSummary(instructions.dialogue) + " · «" + es + "»",
          turns,
          decoys,
          feedback: {
            es: q.feedback.es,
            en: turns.join(" "),
          },
        };
      }
      case "pairs": {
        const pairs = Array.from({ length: 3 + level }, (_, i) => at(n + i, i)).map(
          ({ es, en }) => ({ es, en }),
        );
        return {
          ...q,
          prompt: instructionSummary(instructions.pairs),
          pairs,
          feedback: {
            es: q.feedback.es,
            en: pack.topic.objectives[objective].en,
          },
        };
      }
      case "sort": {
        const groups = [
          { label: "Correcta", items: [] },
          { label: "Con error", items: [] },
        ];
        for (let i = 0; i < 4 + level; i++) {
          const row = at(n + i, i);
          const group = (i + n + round) % 2;
          groups[group].items.push(group ? row.wrong : row.en);
        }
        return {
          ...q,
          prompt: instructionSummary(instructions.sort),
          groups,
          feedback: {
            es: q.feedback.es,
            en: Array.from({ length: 4 + level }, (_, i) => at(n + i, i))
              .filter((_, i) => (i + n + round) % 2)
              .map((row) => row.en)
              .join(" "),
          },
        };
      }
    }
  });
}
export const roundCount = (stage) => (stage === "easy" ? 4 : 3);
export function practiceSet(pack, type, stage, previous, settings) {
  const rounds = Array.from({ length: roundCount(stage) }, (_, i) =>
    practiceRound(pack, type, stage, i, settings),
  );
  const used = new Map();
  for (const a of previous)
    for (const id of a.issued || a.results?.map((r) => r.id) || [])
      used.set(id, Math.max(used.get(id) || 0, a.started));
  const latest = (qs) => Math.max(...qs.map((q) => used.get(q.id) || 0));
  return rounds.sort((a, b) => latest(a) - latest(b))[0];
}
