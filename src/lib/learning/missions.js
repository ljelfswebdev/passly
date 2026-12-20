import { RequestError } from "../request-error.js";
import { adventureId, skillHistory } from "./adventures.js";
import { isJunior, palette } from "./juniors.js";
import { check, openTask, solution, normalized } from "./assessment.js";

function illustration(chapter) {
  return { scene: chapter.scene, description: chapter.description };
}

export function buildTurn(turn, id, chapter, chapters) {
  const { kind, prompt, visual, help, answer, choices, why, target } = turn;
  const play = { kind: kind === "pick" ? "picture" : kind, help };
  if (chapter.scene) play.art = illustration(chapter);
  if (turn.sequence) {
    play.frames = turn.sequence
      .split(/\s+/)
      .map((n) => illustration(chapters.find((item) => item.scene === n)));
  }
  if (kind === "paint") play.part = visual;
  else if (kind === "spot") {
    const labels = choices.split("|");
    play.pins = visual.split(/\s+/).map((point, i) => {
      const [x, y] = point.split(",").map(Number);
      return { x, y, text: labels[i].trim() };
    });
  } else if (visual) play.visual = visual;
  const base = {
    id,
    prompt,
    ...(turn.passage && { passage: turn.passage }),
    play,
    skill: target,
    group: chapter.skill,
    feedback: { es: why, en: answer.split("|")[0] },
  };
  if (kind === "word")
    return { ...base, type: "gap", accepted: answer.split("|"), ignorePunctuation: true };
  if (kind === "spell") return { ...base, type: "arrange", accepted: [answer.split("").join(" ")] };
  if (kind === "order") return { ...base, type: "arrange", accepted: [answer] };
  if (kind === "say" || kind === "write")
    return {
      ...base,
      type: kind === "say" ? "speaking" : "writing",
      ...(turn.minimum && { minimum: Number(turn.minimum) }),
      model: answer,
      checklist: [help],
    };
  const options = choices.split("|").map((text, i) => ({ id: String(i), text: text.trim() }));
  return { ...base, type: "single", options, answer: options.find((o) => o.text === answer).id };
}

export function chapterTurns(chapters, route, index) {
  const chapter = chapters[index];
  return chapter.turns.map((turn, i) =>
    buildTurn(turn, adventureId(route, index) + "-" + i, chapter, chapters),
  );
}

export function wordReview(pack, word, previousId = "") {
  // Keep the target word, but vary how it is retrieved. When the last
  // miss and last visit used both formats, give an initial-letter cue.
  const recent = [word.id, previousId];
  const dictation = recent.some((id) => id.startsWith("recall-"));
  const cued = dictation && recent.some((id) => id.startsWith("dictation-"));
  const original = word.id.replace(/^(?:recall-|dictation-|cued-)+/, "");
  const colour = !dictation && word.practiceKind === "paint";
  const prompt = colour ? pack.copy.colourReview : pack.copy.wordReview;
  const base = {
    id: (cued ? "cued-" : dictation ? "dictation-" : "recall-") + original,
    practiceKind: word.practiceKind,
    skill: word.skill,
    group: word.label,
    prompt: prompt.replace("{word}", word.skill),
    feedback: { en: word.skill, es: pack.copy.again },
  };
  if (dictation) {
    return {
      ...base,
      type: "gap",
      ...(cued && { passage: word.skill[0].padEnd(word.skill.length, "_") }),
      play: { kind: "word", recall: true, speech: word.skill, help: pack.copy.again },
      accepted: [word.skill],
      ignorePunctuation: true,
    };
  }
  if (colour) {
    const options = Object.keys(palette).map((text) => ({ id: text, text }));
    return {
      ...base,
      type: "single",
      play: { kind: "paint", part: "spots", recall: true, help: pack.copy.again },
      answer: word.skill,
      options,
    };
  } else {
    return {
      ...base,
      type: "arrange",
      play: { kind: "order", recall: true, speech: word.skill, help: pack.copy.again },
      accepted: [word.skill.split("").join(" ")],
    };
  }
}

export function missionFor(pack, route, stop, history, day, team = false) {
  const chapters = pack?.levels?.[route];
  if (!isJunior(route) || !Number.isInteger(stop) || !chapters?.[stop])
    throw new RequestError("Ejercicio no disponible.", 404);
  const chapter = chapters[stop];
  const questions = chapterTurns(chapters, route, stop);
  const { title, opening, example, ending, prize, skill, home } = chapter;
  const story = {
    title,
    opening,
    example,
    ending,
    prize,
    skill,
    home,
    stop,
    ...(chapter.scene && illustration(chapter)),
  };
  if (!team) {
    const due = skillHistory(history, route).due.filter((s) => s.day < day);
    const variants = chapters.flatMap((_, i) => chapterTurns(chapters, route, i));
    // Free quick games can transfer a missed word into a different task.
    // Derive the word on the server from a checked, submitted item.
    const word = due.find((item) => item.practiceKind && /^[a-z]{2,15}$/.test(item.skill));
    if (word) {
      questions.unshift(wordReview(pack, word));
      return { story, questions };
    }
    for (const item of due) {
      const variant = variants.find(
        (q) =>
          q.skill === item.skill &&
          !openTask(q) &&
          q.id !== item.id &&
          !questions.some((turn) => turn.id === q.id),
      );
      if (variant) {
        questions.unshift({ ...variant, play: { ...variant.play, recall: true } });
        break;
      }
    }
  }
  return { story, questions };
}

export function eligibleGame(a) {
  return (
    isJunior(a.route) &&
    !a.timed &&
    !a.deadline &&
    !a.pendingAudioSeconds &&
    !a.assignment &&
    (["adventure", "mystery"].includes(a.mode) ||
      (a.practice && ["lesson", "focus", "paper"].includes(a.mode))) &&
    a.questions.every((q) => q.play)
  );
}

export function skillFor(q) {
  if (q.skill) return q.skill;
  if (q.type === "speaking" || q.type === "writing") return q.group;
  if (q.topicId) return q.hint || q.group || q.slug;
  if (q.play.kind === "paint" || q.play.kind === "picture" || q.play.kind === "hunt" || q.options) {
    return normalized(solution(q)).replace(/^[^a-z]+/i, "") || q.group;
  }
  return q.group;
}

export function evidence(a, q) {
  const first = a.answers[q.id];
  return {
    skill: skillFor(q),
    ...(q.play.recall && q.practiceKind && { practiceKind: q.practiceKind }),
    ...(a.access === "free" &&
      a.mode === "paper" &&
      ["paint", "hunt", "picture"].includes(q.play.kind) && { practiceKind: q.play.kind }),
    skipped: !first?.trim() || (q.play.kind === "write" && !a.checked[q.id]),
    spoken: q.type === "speaking" && !!first?.trim(),
    helped: !!a.assisted[q.id] || !!a.rehearsal || (!!q.play.recall && q.id.startsWith("cued-")),
    repaired: !!a.repairs?.[q.id] && check(q, a.repairs[q.id]) === true,
  };
}

// Reissue only missed questions from a personal, accessible game.
// A shorter rehearsal never completes another catalogue round.
export function rehearsalItems(a) {
  if (!a.submitted || !a.casual || a.team || !eligibleGame(a))
    throw new RequestError("Ejercicio no disponible.", 404);
  const items = a.questions.filter((q) => check(q, a.answers[q.id]) === false).slice(0, 3);
  if (!items.length) throw new RequestError("Ejercicio no disponible.", 404);
  return items;
}
