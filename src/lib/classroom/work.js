import { skillPractice } from "../learning/recovery.js";
import { challengeRound, practicePriorities, learningEvidence } from "../learning/challenges.js";
import { examLevels } from "../learning/challenge-fields.js";
import { activityTitle } from "./language.js";
import { createHash } from "node:crypto";
import { conflict, store } from "../db.js";
import { siteFields } from "../admin/site.js";
import { readPublished, revision } from "../admin/catalogue.js";
import { permitted } from "../billing/access.js";
import { dayKey } from "../learning/progress.js";
import { assignedMystery } from "../learning/mysteries.js";
import { evidence } from "../learning/missions.js";
import { history, freezeRound } from "../learning/attempts.js";
import {
  challengeComplete,
  applyChange,
  check,
  marks,
  openTask,
  project,
  solved,
} from "../learning/assessment.js";
import { answered } from "../learning/exercises.js";
import { RequestError } from "../request-error.js";
import { assignedTo, assignmentIn, closed, questionsFor } from "./assignments.js";
import { teacherRoom } from "./rooms.js";

const unavailable = () => new RequestError("Entrega no disponible.", 404);
const guardOpen = (row) => {
  if (closed(row)) throw new RequestError("Esta tarea está cerrada.", 403);
};

async function classMystery(task, room, student, account) {
  // Guest pupils on shared devices only use their own class record.
  const owner = account && account._id === student.account ? account : null;
  const [pack, personal, previous] = await Promise.all([
    revision(task.hash),
    history(owner?._id),
    store().list(
      "classWork",
      {
        room: room._id,
        student: student.id,
        mode: "mystery",
        route: task.route,
      },
      "started",
      0,
      { questions: 0, answers: 0, repairs: 0, story: 0, gameCopy: 0 },
    ),
  ]);
  const rounds = [...previous, ...personal.filter((row) => permitted(row, owner))];
  return {
    ...assignedMystery(pack, task, rounds),
    gameCopy: pack.copy,
    route: task.route,
    practice: true,
    casual: true,
  };
}

async function classChallenge(task, room, student, account) {
  const { route, path, caseIndex } = task;
  const owner = account && account._id === student.account ? account : null;
  const [pack, personal, previous] = await Promise.all([
    revision(task.hash),
    history(owner?._id),
    store().list("classWork", { room: room._id, student: student.id, route }, "started", 0, {
      questions: 0,
      answers: 0,
      drafts: 0,
      grades: 0,
      story: 0,
      gameCopy: 0,
    }),
  ]);
  const rounds = [...personal.filter((row) => permitted(row, owner)), ...previous]
    .filter((a) => a.route === route && a.submitted)
    .sort((a, b) => b.submitted - a.submitted);
  const { seen } = practicePriorities(rounds, route);
  const extra = await skillPractice(rounds, route, await readPublished(), () => true);
  const questions = challengeRound(pack, route, caseIndex, path, rounds, extra, task.count);
  return {
    questions,
    route,
    practice: true,
    repeat: questions.some((q) => seen.has(q.id)),
    challenge: {
      path,
      level: task.level,
      index: caseIndex,
      brief: path === "boost" ? pack.labels.practice : pack.levels[route][caseIndex].brief,
    },
  };
}

export async function startWork({ room, student, account }, input) {
  const row = await assignmentIn(room, input.assignment);
  if (!assignedTo(row, student)) throw unavailable();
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
  const { questions, ...settings } =
    task.kind === "challenge"
      ? await classChallenge(task, room, student, account)
      : task.kind === "mystery"
        ? await classMystery(task, room, student, account)
        : await questionsFor(task, await siteFields());
  const now = Date.now();
  try {
    await store().save("classWork", {
      ...filter,
      _id: id,
      number,
      title: task.title,
      mode: task.kind,
      route: task.route,
      ...(task.kind === "lesson" && { topic: task.source, stage: task.stage }),
      revision: task.hash,
      started: now,
      lastActive: now,
      submitted: null,
      practice: false,
      ...settings,
      ...(task.kind === "mystery" && { issued: questions.map((q) => q.id) }),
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
  if (!assignedTo(assignment, student)) throw unavailable();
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
    if (work.challenge && !challengeComplete(work))
      throw new RequestError("Completa el reto.", 409);
    if (Object.hasOwn(examLevels, work.route)) {
      work.results = work.questions.map((q) => ({
        ...learningEvidence(
          work.topic ? { ...q, topicId: work.topic } : q,
          work.answers,
          work.assisted,
        ),
        stage: q.stage || work.stage,
      }));
      work.missedSkills = [
        ...new Set(work.results.filter((r) => r.correct === false).map((r) => r.skill)),
      ];
      if (work.challenge?.path === "boost") {
        work.independent = !work.repeat && work.results.every((r) => r.correct && !r.helped);
      }
    }
    if (work.mode === "mystery") {
      if (!work.questions.every((q) => solved(work, q))) {
        throw new RequestError("Completa el reto.", 409);
      }
      work.completed = true;
      work.story.ending = work.questions.at(-1).resolution;
      work.localDay = dayKey(work.lastActive, session.account?.zone);
      work.results = work.questions.map((q) => ({
        id: q.id,
        label: q.group,
        correct: check(q, work.answers[q.id]),
        ...evidence(work, q),
      }));
    }
    work.submitted = work.lastActive;
    work.score = marks(work.questions, work.answers);
    work.wrong = work.questions.flatMap((q, i) =>
      check(q, work.answers[q.id]) === false ? [i] : [],
    );
    if (work.mode === "mystery") {
      work.missedSkills = work.wrong.map((index) => work.results[index].skill);
    }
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
  if (work.results && Object.hasOwn(examLevels, work.route)) {
    work.missedSkills = [...new Set(work.wrong.map((index) => work.results[index].skill))];
  }
  await store().save("classWork", work, input.version);
  return { ok: true };
}

export function summaries(room, filter = {}) {
  return store().list("classWork", { ...filter, room: room._id }, "started", 0, {
    questions: 0,
    answers: 0,
    grades: 0,
    drafts: 0,
    checked: 0,
    flags: 0,
    assisted: 0,
    playback: 0,
    story: 0,
    results: 0,
    repairs: 0,
    gameCopy: 0,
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
  return room.students
    .filter((student) => assignedTo(assignment, student))
    .map((student) => {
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
      if (!assignedTo(assignment, student)) continue;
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
