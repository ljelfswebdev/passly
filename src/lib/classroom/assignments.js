import { randomUUID, randomInt } from "node:crypto";
import { store } from "../db.js";
import { readPublished, revision } from "../admin/catalogue.js";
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
    const questions = pack.questions.map(({ audio, transcript, ...q }) => ({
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

async function chooseTask(input, data) {
  check(input && typeof input.id === "string");
  const paper = data.papers.find((item) => item.id === input.id);
  const topic = paper || data.lessons.find((item) => item.id === input.id);
  check(topic);
  const task = { id: randomUUID(), source: topic.id, kind: topic.kind, hash: topic.hash };
  const level = data.profiles.find((p) => topic.routes.includes(p.id))?.level || topic.level;
  if (paper) return { ...task, title: level + " · " + paper.title, count: paper.count };
  const pack = await revision(topic.hash);
  const { stage, format = "" } = input;
  check(typeof stage === "string" && Object.hasOwn(stages, stage));
  check(
    typeof format === "string" &&
      (!format || (stage !== "selfTest" && Object.hasOwn(formats, format))),
  );
  task.stage = stage;
  task.format = format;
  task.title = [level, topic.title.en, stages[stage], formats[format]].filter(Boolean).join(" · ");
  if (!format) {
    const sets = pack.sets.filter((set) => set.stage === stage);
    const n = stage === "selfTest" ? 1 : 2;
    check(sets.length >= n);
    const offset = randomInt(Math.floor(sets.length / n)) * n;
    task.ids = sets.slice(offset, offset + n).flatMap((s) => s.questionIds);
  } else if (pack.patterns) {
    task.round = randomInt(roundCount(stage));
  } else {
    task.ids = [...pack.questions, ...(pack.drills || [])]
      .filter((q) => q.type === format && q.stage === stage)
      .slice(0, 10)
      .map((q) => q.id);
    check(task.ids.length >= 7);
  }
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
