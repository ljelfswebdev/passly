import { store } from "../db.js";
import { answerText } from "../learning/assessment.js";
import { released } from "./assignments.js";
import { memberships } from "./identity.js";

export async function personalRecord(room, student) {
  const filter = { room: room._id, student: student.id };
  const [works, assignments] = await Promise.all([
    store().list("classWork", filter, "started", 0),
    store().list("assignments", { room: room._id }, "created", 0),
  ]);
  const tasks = new Map(assignments.map((task) => [task._id, task]));
  return {
    name: room.name,
    student: student.name,
    joined: student.joined,
    attempts: works.map((work) => {
      const task = tasks.get(work.assignment);
      const visible = work.submitted && task && released(task);
      return {
        assignment: task?.title,
        title: work.title,
        attempt: work.number,
        started: work.started,
        submitted: work.submitted,
        score: work.score,
        answers: work.questions.map((question, index) => {
          const value = work.answers[question.id];
          return {
            number: index + 1,
            type: question.type,
            response: value ? answerText(question, value) : null,
            feedback: visible ? work.grades?.[question.id] : undefined,
          };
        }),
      };
    }),
  };
}
export async function accountClasses(id) {
  const rooms = await memberships(id);
  return Promise.all(
    rooms.map((room) =>
      personalRecord(
        room,
        room.students.find((s) => s.account === id),
      ),
    ),
  );
}
