import { activityTitle } from "./language.js";
import { createHash } from "node:crypto";
import { conflict, store } from "../db.js";
import { siteFields } from "../admin/site.js";
import { freezeRound } from "../learning/attempts.js";
import { applyChange, check, marks, openTask, project } from "../learning/assessment.js";
import { answered } from "../learning/exercises.js";
import { RequestError } from "../request-error.js";
import { assignmentIn, closed, questionsFor } from "./assignments.js";
import { teacherRoom } from "./rooms.js";

const unavailable = () => new RequestError("Entrega no disponible.", 404);
const guardOpen = (row) => {
  if (closed(row)) throw new RequestError("Esta tarea está cerrada.", 403);
};

export async function startWork({ room, student }, input) {
  const row = await assignmentIn(room, input.assignment);
  guardOpen(row);
  const task = row.tasks.find((t) => t.id === input.task);
  if (!task) throw unavailable();
  const filter = { room: room._id, student: student.id, assignment: row._id, task: task.id };
  const [last] = await store().list("classWork", filter, "number", 1, { questions: 0 });
  if (last && (!last.submitted || !row.retries || input.retry !== true)) return { id: last._id };
  const number = (last?.number || 0) + 1;
  const id = createHash("sha256")
    .update([row._id, student.id, task.id, number].join(":"))
    .digest("hex");
  const { questions, playback } = await questionsFor(task, await siteFields());
  const now = Date.now();
  try {
    await store().save("classWork", {
      ...filter,
      _id: id,
      number,
      title: task.title,
      mode: task.kind,
      revision: task.hash,
      started: now,
      lastActive: now,
      submitted: null,
      practice: false,
      playback,
      questions: freezeRound(questions),
      answers: {},
      assisted: {},
      checked: {},
      flags: {},
      index: 0,
      answered: 0,
    });
  } catch (error) {
    // Reconnecting devices may repeat the same start before the first response.
    if (error.status !== 409 || !(await store().get("classWork", id))) throw error;
  }
  return { id };
}

async function inRoom(room, id) {
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) throw unavailable();
  const work = await store().get("classWork", id);
  if (!work || work.room !== room._id) throw unavailable();
  return work;
}

export async function studentWork({ room, student }, id) {
  const work = await inRoom(room, id);
  if (work.student !== student.id) throw unavailable();
  const assignment = await assignmentIn(room, work.assignment);
  return { work, assignment };
}

export async function answerWork(session, id, input, submit = false) {
  const { work, assignment } = await studentWork(session, id);
  if (work.submitted) return project(work);
  guardOpen(assignment);
  if (!submit && input.request && input.request === work.lastRequest) return project(work);
  if (work.v !== input.v) conflict();
  work.lastActive = Date.now();
  if (submit) {
    work.submitted = work.lastActive;
    work.score = marks(work.questions, work.answers);
    work.wrong = work.questions.flatMap((q, i) =>
      check(q, work.answers[q.id]) === false ? [i] : [],
    );
  } else {
    if (!applyChange(work, input)) return project(work);
    work.answered = work.questions.filter((q) => answered(q, work.answers[q.id])).length;
    if (typeof input.request === "string" && input.request.length <= 50)
      work.lastRequest = input.request;
  }
  try {
    return project(
      submit
        ? await store().save("classWork", work, work.v)
        : await store().saveProgress("classWork", work),
    );
  } catch (error) {
    if (error.status !== 409) throw error;
    const { work: current } = await studentWork(session, id);
    if (current.submitted || (!submit && input.request && current.lastRequest === input.request))
      return project(current);
    throw error;
  }
}

export async function grade(user, input) {
  const room = await teacherRoom(user, input.room);
  const work = await inRoom(room, input.work);
  const q = work.questions.find((item) => item.id === input.question);
  if (
    !work.submitted ||
    !q ||
    !openTask(q) ||
    typeof input.correct !== "boolean" ||
    typeof input.comment !== "string" ||
    input.comment.length > 1500
  )
    throw new RequestError("Revisa la corrección.", 422);
  work.grades = {
    ...work.grades,
    [q.id]: { correct: input.correct, comment: input.comment.trim() },
  };
  work.score = marks(work.questions, work.answers);
  for (const item of work.questions.filter(openTask)) {
    const mark = work.grades[item.id];
    if (!mark) continue;
    work.score.review--;
    work.score.total++;
    work.score[mark.correct ? "correct" : "incorrect"]++;
  }
  work.wrong = work.questions.flatMap((item, index) =>
    (openTask(item) ? work.grades[item.id]?.correct : check(item, work.answers[item.id])) === false
      ? [index]
      : [],
  );
  await store().save("classWork", work, input.version);
  return { ok: true };
}

export function summaries(room, filter = {}) {
  return store().list("classWork", { ...filter, room: room._id }, "started", 0, {
    questions: 0,
    answers: 0,
    grades: 0,
    checked: 0,
    flags: 0,
    assisted: 0,
    playback: 0,
  });
}

export function latest(works, student, task, submittedOnly = false) {
  return works.find(
    (w) => w.student === student && w.task === task && (!submittedOnly || w.submitted),
  );
}

export function totals(works) {
  let correct = 0,
    total = 0,
    review = 0;
  for (const work of works.filter((w) => w?.submitted)) {
    correct += work.score.correct;
    total += work.score.total;
    review += work.score.review;
  }
  return {
    correct,
    total,
    review,
    percent: total ? Math.round((correct / total) * 100) + "%" : "—",
  };
}

export function register(room, assignment, works) {
  return room.students.map((student) => {
    const cells = assignment.tasks.map((task) => {
      const current = latest(works, student.id, task.id);
      const done = latest(works, student.id, task.id, true);
      return { current, done };
    });
    const completed = cells.map((c) => c.done).filter(Boolean);
    return { student, cells, completed: completed.length, score: totals(completed) };
  });
}

export function csvReport(room, assignments, works, c) {
  function escape(value) {
    let text = String(value ?? "");
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  const rows = [
    [
      c.roomName,
      c.student,
      c.assignmentName,
      c.kind,
      c.attempt,
      c.progress,
      c.score,
      c.manualReview,
      c.submitted,
      c.duration + " (s)",
    ],
  ];
  for (const student of room.students) {
    for (const assignment of assignments) {
      for (const task of assignment.tasks) {
        const attempts = works.filter(
          (w) => w.student === student.id && w.task === task.id && w.assignment === assignment._id,
        );
        for (const w of attempts.length ? attempts : [null]) {
          rows.push([
            room.name,
            student.name,
            assignment.title,
            activityTitle(task.title, c),
            w?.number,
            w?.submitted ? c.completed : w ? c.progress : c.pending,
            w?.score?.total ? w.score.correct + "/" + w.score.total : "",
            w?.score?.review,
            w?.submitted ? new Date(w.submitted).toISOString() : "",
            w ? Math.round(((w.submitted || w.lastActive) - w.started) / 1000) : "",
          ]);
        }
      }
    }
  }
  return "\uFEFF" + rows.map((row) => row.map(escape).join(";")).join("\r\n");
}
