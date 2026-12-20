import { siteDocument } from "../admin/site.js";
import { isJunior } from "../learning/juniors.js";
import { createHash, randomUUID, randomInt } from "node:crypto";
import { store } from "../db.js";
import { readPublished, revision } from "../admin/catalogue.js";
import { classroomFormat, teachingFormats } from "./planning.js";
import { formats } from "../learning/exercises.js";
import { stages } from "../learning/constants.js";
import { practiceRound, roundCount } from "../learning/practice-bank.js";
import { RequestError } from "../request-error.js";
import { label, teacherRoom, validId, createRoom } from "./rooms.js";

export const closed = (assignment) =>
  assignment.closed || Boolean(assignment.deadline && Date.now() >= assignment.deadline);
export const released = (assignment) =>
  assignment.released ||
  assignment.feedback === "immediate" ||
  (assignment.feedback === "after" && assignment.deadline && Date.now() >= assignment.deadline);

export const assignedTo = (row, student) => !row.audience || row.audience.includes(student.id);
export async function assignments(room, student) {
  const rows = await store().list("assignments", { room: room._id }, "created", 0);
  return student ? rows.filter((row) => assignedTo(row, student)) : rows;
}
export async function assignmentIn(room, id) {
  const row = await store().get("assignments", validId(id));
  if (!row || row.room !== room._id) throw new RequestError("Tarea no disponible.", 404);
  return row;
}

function check(condition) {
  if (!condition) throw new RequestError("Revisa los ejercicios, el plazo y la corrección.", 422);
}

// Only immutable revision references and the chosen indices are stored on the assignment.
export async function questionsFor(task, settings) {
  const pack = await revision(task.hash);
  if (task.kind === "paper") {
    const transcripts = new Map(
      pack.questions.filter((q) => q.audio).map((q) => [q.id, q.transcript]),
    );
    const questions = pack.questions.map(({ audio, ...q }) => ({
      transcript: transcripts.get(q.audioFrom || q.id),
      ...q,
      hasAudio: Boolean(audio || q.audioFrom),
    }));
    const p = pack.programme;
    return {
      questions,
      playback: p && { continuous: p.continuous, individual: p.individual, help: p.help },
    };
  }
  if (task.format && pack.patterns)
    return { questions: practiceRound(pack, task.format, task.stage, task.round, settings) };
  const bank = [...pack.questions, ...(pack.drills || [])];
  const questions = task.ids.map((id) => bank.find((q) => q.id === id));
  check(questions.every(Boolean));
  return { questions };
}

// Use the same round boundaries in the picker and when resolving a selection.
// Generated practice refers to a numbered round, editorial blocks to question IDs.
function roundsFor(pack, stage, format) {
  if (format && pack.patterns) {
    return Array.from({ length: roundCount(stage) }, (_, round) => ({ round }));
  }
  const ids = format
    ? [...pack.questions, ...(pack.drills || [])]
        .filter((q) => q.stage === stage && classroomFormat(q) === format)
        .map((q) => q.id)
    : pack.sets.filter((set) => set.stage === stage).flatMap((set) => set.questionIds);
  if (ids.length < 7) return [];
  const rounds = [];
  for (let start = 0; start < ids.length; start += 10) {
    rounds.push({ ids: ids.slice(start, start + 10) });
  }
  return rounds;
}

export async function exerciseOptions(user, input) {
  await teacherRoom(user, input.room);
  const data = await readPublished();
  const topic = data.lessons.find((item) => item.id === input.id);
  check(topic);
  const pack = await revision(topic.hash);
  const bank = new Map([...pack.questions, ...(pack.drills || [])].map((q) => [q.id, q]));
  const preview = (q) => q.pairs?.[0].es || q.groups?.[0].items[0] || q.prompt;
  const options = {};
  const available = pack.patterns ? formats : teachingFormats(data.settings.classroom);
  for (const stage of Object.keys(stages)) {
    const types = stage === "selfTest" ? [""] : ["", ...Object.keys(available)];
    options[stage] = types.flatMap((format) => {
      const rounds = roundsFor(pack, stage, format);
      if (!rounds.length) return [];
      const sample = rounds[0].ids
        ? bank.get(rounds[0].ids[0])
        : practiceRound(pack, format, stage, 0, data.settings)[0];
      const example = preview(sample);
      return [
        {
          format,
          example,
          ...(!pack.patterns &&
            topic.byStage && {
              previews: rounds.map(({ ids }) => ids.slice(0, 3).map((id) => preview(bank.get(id)))),
            }),
          counts: rounds.map((row) => row.ids?.length ?? pack.patterns.length),
        },
      ];
    });
  }
  return { hash: topic.hash, options };
}

// A level shares one private revision across classes. Never pass the pack or
// answer keys to the builder, or accept questions supplied by the client.
export async function mysteryLibrary(profiles, lang, revisions = new Map()) {
  const { adventures } = await siteDocument();
  const weekly = adventures?.weekly;
  if (!weekly?.teacher) return { items: [] };
  const items = [];
  for (const { id: route, level } of profiles) {
    if (!isJunior(route) || !weekly.cases[route]?.length) continue;
    const pack = {
      kind: "mystery",
      copy: adventures.copy,
      levels: { [route]: adventures.levels[route] },
      weekly: {
        labels: weekly.labels,
        cases: { [route]: weekly.cases[route] },
        practice: { [route]: weekly.practice?.[route] || [] },
      },
    };
    const hash = createHash("sha256").update(JSON.stringify(pack)).digest("hex");
    revisions.set(hash, { _id: hash, key: "mystery:" + route, pack, created: Date.now() });
    for (const [caseIndex, entry] of weekly.cases[route].entries()) {
      items.push({
        id: "mystery:" + route + ":" + caseIndex,
        hash,
        route,
        level,
        caseIndex,
        kind: "mystery",
        title: [level, caseIndex + 1, entry.title].join(" · "),
        count: 4,
      });
    }
  }
  const { nameEn, nameEs, helpEn, helpEs } = weekly.teacher;
  return { items, label: lang === "en" ? nameEn : nameEs, help: lang === "en" ? helpEn : helpEs };
}

export async function challengeLibrary(profiles, lang, revisions = new Map()) {
  const { challenges } = await siteDocument();
  const items = [];
  if (!challenges) return items;
  const copy = challenges.labels;
  for (const { id: route, level } of profiles) {
    const rows = challenges.levels[route];
    if (!rows) continue;
    const pack = { kind: "challenge", levels: { [route]: rows }, labels: copy };
    const hash = createHash("sha256").update(JSON.stringify(pack)).digest("hex");
    revisions.set(hash, { _id: hash, key: "challenge:" + route, pack, created: Date.now() });
    function add(path, caseIndex, title) {
      items.push({
        id: ["challenge", route, caseIndex, path].join(":"),
        hash,
        route,
        level,
        caseIndex,
        path,
        kind: "challenge",
        title: level + " · " + title,
        count: path === "boost" ? 3 : rows[caseIndex].proof ? 6 : 5,
      });
    }
    add("boost", 0, lang === "en" ? copy.adaptiveEn : copy.adaptive);
    for (const [index, row] of rows.entries()) {
      add("writing", index, row.title + " · Writing");
      add("speaking", index, row.title + " · Speaking");
    }
  }
  return items;
}

async function chooseTask(input, data, mysteries) {
  check(input && typeof input.id === "string");
  if (/^(mystery|challenge):/.test(input.id)) {
    const item = mysteries.find((m) => m.id === input.id);
    check(item && input.hash === item.hash);
    const { id: source, ...task } = item;
    return { ...task, source, id: randomUUID() };
  }
  const paper = data.papers.find((item) => item.id === input.id);
  const topic = paper || data.lessons.find((item) => item.id === input.id);
  check(topic);
  check(input.hash === undefined || input.hash === topic.hash);
  const task = {
    id: randomUUID(),
    source: topic.id,
    route: topic.routes[0],
    kind: topic.kind,
    hash: topic.hash,
  };
  const level = data.profiles.find((p) => topic.routes.includes(p.id))?.level || topic.level;
  if (paper) return { ...task, title: level + " · " + paper.title, count: paper.count };
  const pack = await revision(topic.hash);
  const { stage, format = "" } = input;
  const available = pack.patterns ? formats : teachingFormats(data.settings.classroom);
  check(typeof stage === "string" && Object.hasOwn(stages, stage));
  check(
    typeof format === "string" &&
      (!format || (stage !== "selfTest" && Object.hasOwn(available, format))),
  );
  task.stage = stage;
  task.format = format;
  task.title = [level, topic.title.en, stages[stage], available[format]]
    .filter(Boolean)
    .join(" · ");
  const rounds = roundsFor(pack, stage, format);
  check(rounds.length);
  const index = input.round === undefined ? randomInt(rounds.length) : input.round;
  check(Number.isSafeInteger(index) && index >= 0 && index < rounds.length);
  Object.assign(task, rounds[index]);
  if (rounds.length > 1) task.title += " · " + (index + 1) + "/" + rounds.length;
  task.count = (await questionsFor(task, data.settings)).questions.length;
  check(task.count > 0);
  return task;
}

export async function publish(user, input) {
  const room = await teacherRoom(user, input.room);
  check(
    !room.archived && Array.isArray(input.tasks) && input.tasks.length && input.tasks.length <= 50,
  );
  check(["manual", "immediate", "after"].includes(input.feedback));
  const deadline = input.deadline ?? null;
  check(
    deadline === null
      ? input.feedback !== "after"
      : Number.isSafeInteger(deadline) && deadline > Date.now() && deadline < 8640000000000000,
  );
  const data = await readPublished();
  const revisions = new Map();
  const { items } = input.tasks.some(
    (t) => typeof t?.id === "string" && t.id.startsWith("mystery:"),
  )
    ? await mysteryLibrary(data.profiles, user.teacherLanguage, revisions)
    : { items: [] };
  if (input.tasks.some((t) => typeof t?.id === "string" && t.id.startsWith("challenge:"))) {
    items.push(...(await challengeLibrary(data.profiles, user.teacherLanguage, revisions)));
  }
  const audience = input.audience;
  if (audience !== undefined) {
    check(
      Array.isArray(audience) &&
        audience.length > 0 &&
        audience.length <= room.students.length &&
        new Set(audience).size === audience.length &&
        audience.every((id) => room.students.some((s) => s.id === id)),
    );
  }
  const tasks = await Promise.all(input.tasks.map((item) => chooseTask(item, data, items)));
  const used = new Set();
  for (const task of tasks) {
    const keys = task.ids || [[task.source, task.stage, task.format, task.round].join(":")];
    for (const key of keys) {
      check(!used.has(key));
      used.add(key);
    }
  }
  const title = label(input.title);
  const snapshots = [...revisions.values()].filter((row) => tasks.some((t) => t.hash === row._id));
  if (snapshots.length) await store().insertMissing("revisions", snapshots);
  const saved = await store().save("assignments", {
    _id: randomUUID(),
    room: room._id,
    title,
    created: Date.now(),
    tasks,
    deadline,
    feedback: input.feedback,
    ...(audience && { audience }),
    retries: input.retries === true,
    closed: false,
    released: false,
  });
  return { id: saved._id };
}

async function duplicate(row, roomId) {
  return store().save("assignments", {
    ...row,
    _id: randomUUID(),
    room: roomId,
    created: Date.now(),
    deadline: null,
    feedback: row.feedback === "after" ? "manual" : row.feedback,
    closed: false,
    released: false,
  });
}

export async function duplicateRoom(user, input) {
  const original = await teacherRoom(user, input.room);
  const room = await createRoom(user, input.name);
  for (const row of (await assignments(original)).reverse()) {
    if (!row.audience) await duplicate(row, room._id);
  }
  return { id: room._id };
}

export async function manageAssignment(user, input) {
  const room = await teacherRoom(user, input.room);
  const row = await assignmentIn(room, input.assignment);
  switch (input.action) {
    case "duplicate":
      return { id: (await duplicate({ ...row, title: label(input.name) }, room._id))._id };
    case "close":
      row.closed = true;
      break;
    case "open":
      if (row.deadline && row.deadline <= Date.now()) {
        row.deadline = null;
        if (row.feedback === "after") row.released = true;
      }
      row.closed = false;
      break;
    case "release":
      row.released = true;
      break;
    default:
      throw new RequestError("Acción no válida.");
  }
  await store().save("assignments", row, row.v);
  return { ok: true };
}
