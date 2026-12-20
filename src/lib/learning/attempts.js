import { examLevels } from "./challenge-fields.js";
import { weeklyChallenge, challengeRound, challengeId, skillOf } from "./challenges.js";
import { guidance } from "./progression.js";
import { skillPractice, weakQuestion, examPractice, topicPractice } from "./recovery.js";
import { practiceSet, sessionLength } from "./practice-bank.js";
import { randomUUID, randomInt } from "node:crypto";
import { store, conflict, update } from "../db.js";
import { RequestError } from "../request-error.js";
import { readPublished, revision } from "../admin/catalogue.js";
import {
  challengeComplete,
  correction,
  applyChange,
  marks,
  check,
  project,
  openTask,
  solved,
} from "./assessment.js";
import { mysteryFor, mysteryId, mysteryWeek } from "./mysteries.js";
import { isJunior } from "./juniors.js";
import { missionFor, eligibleGame, evidence, rehearsalItems } from "./missions.js";
import { adventureId, paintedParts } from "./adventures.js";
import { membership, permitted, isTeacher } from "../billing/access.js";
import { linkedBlock } from "./anchors.js";
import { formats, tilesFor, matchesFormat } from "./exercises.js";
import { siteDocument } from "../admin/site.js";
import { stages, routeName } from "./constants.js";
import { reviewQueue, dayKey } from "./progress.js";
const fail = (msg = "Ejercicio no disponible.", status = 404) => {
  throw new RequestError(msg, status);
};
function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function freeze(q) {
  if (q.type === "pairs") {
    const left = shuffle(q.pairs.map((p) => p.es));
    const right = shuffle(q.pairs.map((p) => p.en));
    if (left.every((es, i) => q.pairs.find((p) => p.es === es).en === right[i]))
      right.push(right.shift());
    return { ...q, left, right };
  }
  if (q.type === "sort")
    return {
      ...q,
      labels: q.groups.map((g) => g.label),
      cards: shuffle(q.groups.flatMap((g) => g.items)),
    };
  if (q.replacements) return { ...q, replacements: shuffle(q.replacements) };
  if (q.type === "arrange" || q.type === "dialogue") {
    const sequence = q.turns || tilesFor(q.accepted[0]);
    const tiles = shuffle([...sequence, ...(q.decoys || [])]);
    if (sequence.every((word, i) => word === tiles[i])) tiles.push(tiles.shift());
    return { ...q, tiles, slots: sequence.length };
  }
  if (!q.options) return q;
  const reasons = [];
  let answer;
  const options = shuffle(q.options).map((o) => {
    const id = randomUUID();
    if (q.reasons) reasons.push(q.reasons[q.options.indexOf(o)]);
    if (o.id === q.answer) answer = id;
    return { id, text: o.text };
  });
  return { ...q, options, answer, ...(q.reasons && { reasons }) };
}
// Shuffle once when a round starts, then persist the layout for every resume.
// Avoid long runs where one button wins repeatedly. Keep reasons paired with
// their choices and leave adult exams and multi-part listening in their order.
export function freezeRound(questions) {
  let previous = -1;
  let consecutive = 0;
  return questions.map((q) => {
    const item = freeze(q);
    if (!item.play || !item.options || item.play.kind === "paint") {
      consecutive = 0;
      return item;
    }
    const options = item.options;
    let correct = options.findIndex((option) => option.id === item.answer);
    if (correct === previous && consecutive >= 2) {
      const swap = (correct + 1 + randomInt(options.length - 1)) % options.length;
      [options[correct], options[swap]] = [options[swap], options[correct]];
      if (item.reasons) {
        [item.reasons[correct], item.reasons[swap]] = [item.reasons[swap], item.reasons[correct]];
      }
      correct = swap;
    }
    consecutive = correct === previous ? consecutive + 1 : 1;
    previous = correct;
    return item;
  });
}

export async function history(owner) {
  return owner
    ? (
        await store().list("attempts", { owner }, "started", 10000, {
          questions: 0,
          answers: 0,
          checked: 0,
          flags: 0,
          repairs: 0,
          drafts: 0,
          coach: 0,
        })
      ).filter((a) => !a.team)
    : [];
}
export async function start(input, owner, user) {
  const [{ lessons, papers, profiles, settings }, previous] = await Promise.all([
    readPublished(),
    history(owner),
  ]);
  let route = user?.route || "unknown",
    topic,
    stage,
    part = 0,
    run = randomUUID(),
    title,
    source,
    questions,
    deadline,
    pendingAudioSeconds,
    story,
    challenge,
    coach,
    format,
    mock,
    interactive = false,
    playback,
    hash,
    deck,
    minutes,
    access = "free";
  const { mode } = input;
  let examDate = user?.examDate || "";
  const allowed = lessons.filter((l) => permitted(l, user));
  const team = mode === "adventure" && input.team === true;
  if (mode === "challenge") {
    route = input.route;
    const path = input.path;
    if (
      !owner ||
      !["speaking", "writing"].includes(path) ||
      !profiles.some((p) => p.id === route) ||
      input.caseIndex !== undefined
    )
      fail();
    const site = await siteDocument();
    const current = weeklyChallenge(site.challenges, route, Date.now(), user?.zone);
    if (!current) fail();
    const { index, week, entry } = current;
    const saved = previous.find(
      (a) =>
        a.mode === mode &&
        a.route === route &&
        a.challenge.week === week &&
        a.challenge.path === path,
    );
    if (saved) return project(await owned(saved._id, owner, user));
    challenge = { week, index, path, level: examLevels[route], brief: entry.brief };
    title = entry.title;
    hash = "v" + site.v;
    source = route + "-challenge-" + index;
    const recent = previous
      .filter((a) => a.route === route && a.submitted && permitted(a, user))
      .sort((a, b) => b.submitted - a.submitted);
    const extra = await skillPractice(
      recent,
      route,
      { lessons, papers },
      (item) => item.access === "free" || (item.kind === "lesson" && permitted(item, user)),
    );
    questions = challengeRound(site.challenges, route, index, path, recent, extra);
    // A member's targeted questions follow the source lesson's permissions,
    // including on resume, review and subsequent uses of their history.
    if (
      questions.some(
        (q) => q.topicId && allowed.some((t) => t.id === q.topicId && t.access === "plus"),
      )
    ) {
      access = "plus";
    }
  } else if (mode === "tune" || mode === "recovery") {
    if (typeof input.attempt !== "string") fail();
    const prior = await owned(input.attempt, owner, user);
    route = prior.route;
    const copy = settings.challenges;
    const advice = guidance(
      { ...prior, mock: prior.mock || papers.find((p) => p.id === prior.source)?.mock },
      lessons,
      user,
      copy,
      true,
    );
    if (!advice || !(advice.request.mode === mode || (mode === "tune" && advice.advance))) fail();
    const target = weakQuestion(prior);
    coach = {
      group: target.group,
      prompt: target.prompt,
      example: correction(target, prior.answers[target.id]),
    };
    if (mode === "tune") {
      const lesson = allowed.find((t) => t.id === prior.topic);
      stage = advice.advance ? advice.request.stage : prior.stage;
      questions = await topicPractice(lesson, { ...prior, stage }, previous, settings);
      topic = source = lesson.id;
      access = lesson.access;
      hash = lesson.hash;

      format = prior.format;
      title = copy.practice + " · " + lesson.title.en;
    } else {
      const round = await examPractice(prior, papers, user, previous);
      questions = round.questions;
      source = round.paper.id;
      hash = round.paper.hash;
      access = round.paper.access === "plus" || prior.access === "plus" ? "plus" : "free";
      title = copy.recover + " · " + target.group;
    }
  } else if (mode === "mystery") {
    route = profiles.find((p) => p.id === input.route)?.id;
    if (
      !isJunior(route) ||
      input.team ||
      !owner ||
      input.caseIndex !== undefined ||
      input.assignment !== undefined
    )
      fail();
    const now = Date.now();
    const { week } = mysteryWeek(now, user?.zone);
    const saved = previous.find(
      (a) => a.mode === mode && a.route === route && a.story?.week === week,
    );
    if (saved) return project(await owned(saved._id, owner, user));
    const site = await siteDocument();
    const mystery = mysteryFor(
      site.adventures,
      route,
      previous.filter((a) => permitted(a, user)),
      now,
      user?.zone,
    );
    story = mystery.story;
    questions = mystery.questions;
    source = route + "-mystery-" + week;
    title = story.title;
    hash = "v" + site.v;
  } else if (mode === "adventure") {
    if (team && (!isTeacher(user) || owner !== user._id)) fail("Acceso restringido.", 403);
    route = profiles.find((p) => p.id === input.route)?.id;
    if (!isJunior(route)) fail();
    const site = await siteDocument();
    const mission = missionFor(
      site.adventures,
      route,
      input.stop,
      previous,
      dayKey(Date.now(), user?.zone),
      team,
    );
    story = mission.story;
    questions = mission.questions;
    title = story.title;
    hash = "v" + site.v;
    source = adventureId(route, input.stop);
  } else if (mode === "rehearsal") {
    if (typeof input.attempt !== "string") fail();
    const prior = await owned(input.attempt, owner, user);
    if (!permitted(prior, user)) fail("Acceso restringido.", 403);
    questions = rehearsalItems(prior);
    hash = prior.revision;
    route = prior.route;
    access = prior.access;
    title = prior.title;
    source = "rehearsal";
  } else if (mode === "diagnostic") {
    route = profiles.find((r) => r.id === input.route)?.id || "unknown";
    examDate =
      /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !isNaN(Date.parse(input.date)) ? input.date : "";
    if (user) await update("users", owner, (u) => ({ ...u, route, examDate }));
    title = settings.diagnosticPage.label;
    source = "diagnostic";
    const site = await siteDocument();
    hash = "v" + site.v;
    const targets = site.diagnostic.filter((q) => q.route === route);
    const general = site.diagnostic.filter((q) => !q.route);
    questions = (targets.length ? targets : general).map((q) => ({
      ...q,
      slug: lessons.find((t) => t.id === q.topicId)?.slug,
      block: linkedBlock(q),
    }));
  } else if (mode === "offline") {
    if (!user || owner !== user._id) fail("Inicia sesión para continuar.", 401);
    const lesson = lessons.find((t) => t.id === input.topic && t.access === "free");
    if (!lesson) fail();
    const pack = await revision(lesson.hash);
    const choices = pack.questions.filter(
      (q) =>
        q.type === "single" &&
        q.options?.length &&
        q.stage !== "selfTest" &&
        !q.audio &&
        !q.audioFrom &&
        !q.image &&
        !q.passage &&
        (!q.play || q.play.kind === "voice"),
    );
    if (!choices.length) fail();
    questions = shuffle(choices)
      .slice(0, 7)
      .map((q) => ({
        ...q,
        topicId: lesson.id,
        slug: lesson.slug,
        block: linkedBlock(q),
      }));
    title = lesson.title.en;
    source = lesson.id;
    hash = lesson.hash;
    if (!lesson.routes.includes(route)) route = lesson.routes[0];
  } else if (mode === "review") {
    // Only reissue the learner's own already-visible diagnostic questions.
    // No request parameters can select questions from a restricted lesson.
    if (typeof input.attempt !== "string") fail();
    const prior = await owned(input.attempt, owner, user);
    if (
      !prior.submitted ||
      !["diagnostic", "review"].includes(prior.mode) ||
      prior.access !== "free"
    )
      fail();
    const first = prior.questions.find((q) => q.id === input.question);
    if (!first) fail();
    const missed = new Set(prior.results.filter((r) => r.correct === false).map((r) => r.id));
    const rank = (q) => Number(q.topicId !== first.topicId) * 2 + Number(!missed.has(q.id));
    const others = prior.questions
      .filter((q) => q.id !== first.id)
      .sort((a, b) => rank(a) - rank(b));
    questions = [first, ...others.slice(0, 2)];
    route = prior.route;
    title = settings.diagnosticPage.label + " · " + (settings.studio?.due || "Repaso");
    source = "review";
    hash = prior.revision;
  } else if (mode === "paper") {
    const p = papers.find((p) => p.slug === input.slug);
    if (!p) fail();
    if (!permitted(p, user)) fail("Revisa tu plan para acceder a este simulacro.", 403);
    const paper = await revision(p.hash);
    interactive =
      input.timed !== true &&
      !paper.mock &&
      isJunior(paper.route) &&
      paper.questions.every((q) => q.play && (!openTask(q) || q.type === "speaking"));
    if (paper.programme) {
      const { continuous, individual, help } = paper.programme;
      playback = { continuous, individual, help };
    }
    mock = !!p.mock;
    source = p.id;
    if (["vocabulary", "recall", "dictation"].includes(p.training)) deck = p.deck;
    hash = p.hash;
    route = paper.route;
    title = routeName(route, profiles) + " · " + paper.title;
    access = p.access;
    minutes = paper.minutes;
    // Audio stays in the immutable revision. Attempts only need the transcript for review.
    const tracks = new Map(paper.questions.filter((q) => q.audio).map((q) => [q.id, q.transcript]));
    questions = paper.questions.map(({ audio, ...question }) => {
      if (!audio && !question.audioFrom) return question;
      return {
        ...question,
        hasAudio: true,
        transcript: tracks.get(question.audioFrom || question.id),
      };
    });
    if (input.timed === true) {
      if (questions.every((question) => question.hasAudio)) pendingAudioSeconds = minutes * 60;
      else deadline = Date.now() + minutes * 60000;
    }
  } else if (mode === "lesson") {
    const t = lessons.find((l) => l.id === input.topic);
    if (!t || !Object.hasOwn(stages, input.stage)) fail();
    if (!permitted(t, user)) fail("Revisa tu plan para acceder a este tema.", 403);
    access = t.access;
    if (!t.routes.includes(route)) route = t.routes[0];
    topic = t.id;
    source = t.id;
    hash = t.hash;
    stage = input.stage;
    if (input.previous) {
      const prior = previous.find(
        (a) =>
          a._id === input.previous &&
          a.submitted &&
          a.topic === topic &&
          a.stage === stage &&
          a.mode === "lesson" &&
          permitted(a, user) &&
          a.part === 0 &&
          a.score?.total === 5 &&
          stage !== "selfTest",
      );
      if (!prior) fail();
      const second = previous.find((a) => a.part === 1 && a.run === prior.run);
      if (second) return project(await owned(second._id, owner, user));
      hash = prior.revision;
      part = 1;
      run = prior.run;
    }
    const pack = await revision(hash);
    const sets = pack.sets.filter((s) => s.stage === stage);
    const series = previous.filter(
      (a) => a.source === source && a.stage === stage && a.revision === hash && a.part === 0,
    );
    const size = stage === "selfTest" ? 1 : 2;
    const offset = part
      ? series.find((a) => a.run === run).offset
      : (series.length * size) % sets.length;
    // A new level plays both editorial blocks together. Keep old half-finished
    // attempts resumable on the exact revision on which the student started.
    const ids = sets.slice(offset + part, offset + size).flatMap((set) => set.questionIds);
    title = t.title.en + " · " + stages[stage] + (part ? " · 2/2" : "");
    const ordered = isJunior(route) ? shuffle(ids) : ids;
    questions = ordered.map((id) => {
      const q = pack.questions.find((q) => q.id === id);
      return {
        ...q,
        topicId: topic,
        slug: t.slug,
        hint: pack.topic.objectives[q.objective].es,
        block: linkedBlock({ ...q, topicId: topic }),
        offset,
      };
    });
  } else if (mode === "focus" && input.topic) {
    const t = lessons.find((l) => l.id === input.topic);
    if (
      !t ||
      !["easy", "medium", "hard"].includes(input.stage) ||
      !Object.hasOwn(formats, input.format)
    )
      fail();
    if (!permitted(t, user)) fail("Revisa tu plan para acceder a este tema.", 403);
    topic = t.id;
    if (!t.routes.includes(route)) route = t.routes[0];
    stage = input.stage;
    access = t.access;
    hash = t.hash;
    const pack = await revision(hash);
    const past = previous.filter((a) => a.revision === hash && a.mode === "focus");
    const pool = pack.patterns
      ? practiceSet(pack, input.format, stage, past, settings)
      : shuffle(
          [...pack.questions, ...(pack.drills || [])].filter(
            (q) => q.stage === stage && matchesFormat(q, input.format, input.activity),
          ),
        );
    if (pool.length < 7) fail("Este ejercicio no tiene suficientes preguntas.");
    const used = new Set(past.flatMap((a) => a.issued || a.results?.map((q) => q.id) || []));
    if (!input.replay && pool.every((q) => used.has(q.id)))
      fail("Ya has visto todas las series. Vuelve al tema y elige Repasar para repetirlas.", 409);
    const unseen = pool.filter((q) => !used.has(q.id));
    const next = unseen.length ? unseen : pool;
    questions = shuffle(next.slice(0, sessionLength)).map((q) => ({
      ...q,
      topicId: topic,
      slug: t.slug,
      block: linkedBlock({ ...q, topicId: topic }),
      hint: pack.patterns
        ? pack.topic.summary || pack.topic.blocks.find((b) => b.kind === "form").rows[0].es
        : pack.topic.objectives[q.objective].es,
    }));
    source = "focus-" + input.format;
    const gameName =
      input.activity === "memory"
        ? settings.juniors?.memory
        : input.activity === "picture"
          ? settings.juniors?.picture
          : null;
    title = t.title.en + " · " + (gameName || formats[input.format]) + " · " + stages[stage];
  } else if (["mixed", "quick", "retry", "focus"].includes(mode)) {
    if (mode === "focus" && input.stage) fail();
    if (profiles.some((profile) => profile.id === input.route)) route = input.route;
    const queue = reviewQueue(previous);
    if (route === "unknown" && membership(user) === "juniors")
      route = profiles.find((p) => isJunior(p.id))?.id || route;
    const pool = input.topic
      ? allowed.filter((t) => t.id === input.topic)
      : allowed.filter((t) => route === "unknown" || t.routes.includes(route));
    if (input.topic && pool.length && !pool[0].routes.includes(route)) route = pool[0].routes[0];
    if (!pool.length && input.topic && lessons.some((t) => t.id === input.topic))
      fail("Revisa tu plan para acceder a este tema.", 403);
    if (!pool.length) fail();
    const shortReview =
      mode === "retry" && input.short === true && Boolean(input.topic && input.objective);
    const minimum = shortReview ? 3 : 7;
    const dueTopics = new Set(queue.filter((q) => q.due <= Date.now()).map((q) => q.topic));
    // A mixed review must keep one membership scope, even for teachers.
    const subset = shuffle(pool.filter((t) => isJunior(t.routes[0]) === isJunior(route)))
      .sort((a, b) =>
        mode === "quick" ? Number(dueTopics.has(b.id)) - Number(dueTopics.has(a.id)) : 0,
      )
      .slice(0, 10);
    if (!subset.length) fail();
    const packs = await Promise.all(subset.map((t) => revision(t.hash)));
    const seen = new Set(previous.flatMap((p) => p.issued || p.results?.map((r) => r.id) || []));
    const due = new Set(queue.filter((r) => r.due <= Date.now()).map((r) => r.key));
    const rank = (q) =>
      (mode === "quick" && due.has(q.topicId + "/" + q.objective) ? 0 : 2) + Number(seen.has(q.id));
    let candidates = packs.flatMap((p) =>
      p.questions
        .filter((q) => q.stage !== "selfTest" && (!stage || q.stage === stage))
        .map((q) => ({
          ...q,
          topicId: p.topic.id,

          slug: p.topic.slug,
          block: linkedBlock({ ...q, topicId: p.topic.id }),
        })),
    );
    if (
      mode === "retry" &&
      input.objective &&
      candidates.filter((q) => q.objective === input.objective).length >= minimum
    )
      candidates = candidates.filter((q) => q.objective === input.objective);
    if (mode === "focus") {
      if (!Object.hasOwn(formats, input.format)) fail();
      candidates = candidates.filter((q) => matchesFormat(q, input.format));
    }
    if (!candidates.length) fail("No hay ejercicios disponibles de este tipo.");
    const signatures = new Set();
    const ranked = shuffle(candidates)
      .sort((a, b) => rank(a) - rank(b))
      .filter((q) => {
        // Directions for a matching or grouping activity can be identical.
        // Compare the actual cards in those cases.
        const signature = JSON.stringify(q.pairs || q.groups || q.turns || q.prompt).toLowerCase();
        if (signatures.has(signature)) return false;
        signatures.add(signature);
        return true;
      });
    if (ranked.length < minimum) fail("Este ejercicio no tiene suficientes preguntas.");
    if (mode === "mixed") {
      // Spread formats over the session, keeping unseen exercises first within each bucket.
      const buckets = new Map();
      for (const q of ranked) {
        if (!buckets.has(q.type)) buckets.set(q.type, []);
        buckets.get(q.type).push(q);
      }
      questions = [];
      while (questions.length < Math.min(10, ranked.length)) {
        for (const bucket of buckets.values())
          if (bucket.length && questions.length < 10) questions.push(bucket.shift());
      }
    } else {
      questions = ranked.slice(0, shortReview ? 3 : mode === "quick" ? 7 : sessionLength);
    }
    access = questions.some((q) => pool.find((p) => p.id === q.topicId).access === "plus")
      ? "plus"
      : "free";
    source = mode === "focus" ? mode + "-" + input.format : mode;
    title = {
      focus: formats[input.format],
      mixed: "Práctica mixta",
      quick: "Repaso rápido",
      retry: "Repaso del tema",
    }[mode];
  } else fail();
  const now = Date.now();
  const seen = new Set(
    previous
      .filter((p) => mode !== "focus" || !hash || p.revision === hash)
      .flatMap((p) => p.issued || p.results?.map((r) => r.id) || []),
  );
  const a = {
    _id: randomUUID(),
    owner,
    ...(story && { story }),
    ...(team && { team: true, expireAt: new Date(now + 86400000) }),
    ...(mode === "rehearsal" && { rehearsal: true }),
    ...(challenge && { challenge }),
    ...(coach && { coach }),
    ...(mock && { mock }),
    format: mode === "focus" ? input.format : format,
    ...(mode === "focus" &&
      input.topic &&
      questions[0].play &&
      input.activity && { activity: questions[0].play.kind }),
    slug: mode === "paper" ? input.slug : undefined,
    route,
    examDate,
    mode,
    access,
    title,
    source,
    topic,
    stage,
    part,
    offset: questions[0].offset || 0,
    run,
    revision: hash,
    ...(deck && { deck }),
    ...(playback && { playback }),
    issued: questions.map((q) => q.id),
    repeat: questions.some((q) => seen.has(q.id)) || input.replay === true,
    started: now,
    deadline: deadline || null,
    timed: !!deadline || !!pendingAudioSeconds,
    ...(pendingAudioSeconds && { pendingAudioSeconds }),
    practice:
      (mode !== "paper" || interactive) &&
      mode !== "diagnostic" &&
      stage !== "selfTest" &&
      !(["mixed", "focus", "quick"].includes(mode) && input.feedback === "end"),
    questions: freezeRound(questions),
    answers: {},
    assisted: {},
    flags: {},
    checked: {},
    index: 0,
    submitted: null,
    ...(!user ? { expireAt: new Date(now + 30 * 86400000) } : {}),
  };
  if (mode === "rehearsal" || eligibleGame(a)) a.casual = true;
  if (mode === "challenge") {
    a._id = challengeId(owner, route, challenge.week, challenge.path);
    await store().insertMissing("attempts", [{ ...a, v: 1 }]);
    return project(await owned(a._id, owner, user));
  }
  if (mode === "mystery") {
    // A second tab starting the same case must receive the same frozen deck.
    a._id = mysteryId(owner, route, story.week);
    await store().insertMissing("attempts", [{ ...a, v: 1 }]);
    return project(await owned(a._id, owner, user));
  }
  return project(await store().save("attempts", a));
}
export async function owned(id, owner, user) {
  const a = owner && (await store().get("attempts", id));
  if (!a || a.owner !== owner) fail("No se encuentra este intento.");
  if (a.team && !isTeacher(user)) fail("Acceso restringido.", 403);
  if (!a.submitted && !a.deadline && !permitted(a, user))
    fail("Tu borrador está guardado. Revisa tu plan para continuar.", 403);
  return a;
}
export async function saveAnswer(id, owner, user, input) {
  if (input.startAudio === true) {
    // The first playing event starts the clock. Concurrent tabs and retries
    // must read the original deadline, even if they race the first write.
    const attempt = await update("attempts", id, (a) => {
      if (!owner || a.owner !== owner) fail();
      if (a.team && !isTeacher(user)) fail("Acceso restringido.", 403);
      if (a.submitted || a.deadline) return null;
      if (!permitted(a, user)) fail("Acceso restringido.", 403);
      if (!a.pendingAudioSeconds) return null;
      a.started = Date.now();
      a.lastActive = a.started;
      a.deadline = a.started + a.pendingAudioSeconds * 1000;
      delete a.pendingAudioSeconds;
      return a;
    });
    if (!attempt.submitted && attempt.deadline && attempt.deadline <= Date.now()) {
      return project(await submit(id, owner, user));
    }
    return project(attempt);
  }
  const a = await owned(id, owner, user);
  if (a.submitted || (a.deadline && Date.now() >= a.deadline))
    return project(await submit(id, owner, user));
  if (input.request && input.request === a.lastRequest) return project(a);
  if (input.v !== a.v) conflict();
  if (!applyChange(a, input)) return project(a);
  if (typeof input.request === "string" && input.request.length <= 50)
    a.lastRequest = input.request;
  a.lastActive = Date.now();
  return project(await store().saveProgress("attempts", a));
}
export async function importWorksheet(user, input) {
  if (!user || typeof input?.id !== "string" || !Array.isArray(input.answers)) fail();
  const a = await owned(input.id, user._id, user);
  if (a.mode !== "offline" || a.access !== "free") fail();
  if (a.submitted) return { id: a._id };
  if (a.v !== input.version) conflict();
  if (
    input.answers.length !== a.questions.length ||
    !input.answers.every(
      (value, i) => typeof value === "string" && a.questions[i].options.some((o) => o.id === value),
    )
  ) {
    fail("Revisa las respuestas.", 422);
  }
  const answers = Object.fromEntries(a.questions.map((q, i) => [q.id, input.answers[i]]));
  await finishAttempt(a._id, user._id, user, a.v, answers);
  return { id: a._id };
}

export async function submit(id, owner, user, expected) {
  return finishAttempt(id, owner, user, expected);
}

async function finishAttempt(id, owner, user, expected, worksheetAnswers) {
  return update("attempts", id, (a) => {
    if (!owner || a.owner !== owner) fail();
    if (a.team && !isTeacher(user)) fail("Acceso restringido.", 403);
    if (a.submitted) return null;
    if (!a.deadline && !permitted(a, user)) fail("Acceso restringido.", 403);
    const now = Date.now();
    if (expected !== undefined && expected !== a.v && (!a.deadline || a.deadline > now)) conflict();
    if (a.challenge && !challengeComplete(a)) fail("Completa el reto.", 409);
    if (worksheetAnswers) a.answers = worksheetAnswers;
    if (a.mode === "mystery") {
      if (!a.questions.every((q) => solved(a, q))) fail("Completa el reto.", 409);
      a.story.ending = a.questions.at(-1).resolution;
    }
    a.submitted = Math.min(now, a.deadline || now);
    a.localDay = dayKey(a.submitted, user?.zone);
    a.score = marks(a.questions, a.answers);
    if (a.score.review)
      a.openAnswered = a.questions.some((q) => openTask(q) && a.answers[q.id]?.trim());
    if (a.casual) {
      a.completed =
        a.questions.some((q) => a.checked[q.id]) &&
        a.questions.every((q) => a.checked[q.id] || openTask(q));
      const picture = paintedParts(a.questions, { ...a.answers, ...a.repairs });
      if (Object.keys(picture).length) a.picture = picture;
    }
    a.results = a.questions.map((q, index) => ({
      key: a.deck ? a.deck + "/" + index : (q.topicId || a.source) + "/" + (q.objective || q.group),
      ...(a.deck && { deck: a.deck, source: a.source }),
      id: q.id,
      topic: q.topicId,
      slug: q.slug,
      block: q.block,
      objective: q.objective,
      label: a.deck ? q.group + " · " + (index + 1) : q.group || q.hint || q.slug,
      correct: check(q, a.answers[q.id]),
      open: openTask(q),
      ...(Object.hasOwn(examLevels, a.route) && {
        skill: skillOf(q),
        stage: q.stage || a.stage,
        helped: !!a.assisted[q.id],
      }),
      ...(a.casual && evidence(a, q)),
    }));
    a.usedHints = Object.keys(a.assisted).length > 0;
    return a;
  });
}
