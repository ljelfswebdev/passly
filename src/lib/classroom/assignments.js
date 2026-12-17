import { randomUUID, randomInt } from "node:crypto";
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

export function assignments(room) {
  return store().list("assignments", { room: room._id }, "created", 0);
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

async function chooseTask(input, data) {
  check(input && typeof input.id === "string");
  const paper = data.papers.find((item) => item.id === input.id);
  const topic = paper || data.lessons.find((item) => item.id === input.id);
  check(topic);
  check(input.hash === undefined || input.hash === topic.hash);
  const task = { id: randomUUID(), source: topic.id, kind: topic.kind, hash: topic.hash };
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
  const tasks = await Promise.all(input.tasks.map((item) => chooseTask(item, data)));
  const used = new Set();
  for (const task of tasks) {
    const keys = task.ids || [[task.source, task.stage, task.format, task.round].join(":")];
    for (const key of keys) {
      check(!used.has(key));
      used.add(key);
    }
  }
  const saved = await store().save("assignments", {
    _id: randomUUID(),
    room: room._id,
    title: label(input.title),
    created: Date.now(),
    tasks,
    deadline,
    feedback: input.feedback,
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
  for (const row of (await assignments(original)).reverse()) await duplicate(row, room._id);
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
