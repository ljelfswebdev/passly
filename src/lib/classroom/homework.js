import { memberships } from "./identity.js";
import { closed, assignments } from "./assignments.js";
import { summaries } from "./work.js";
import { isTeacher } from "../billing/access.js";
import { store } from "../db.js";

export async function upcoming(user) {
  const rooms = await memberships(user._id);
  const tasks = await Promise.all(
    rooms
      .filter((room) => !room.archived)
      .map(async (room) => {
        const member = room.students.find((s) => s.account === user._id);
        if (!member || !isTeacher(await store().get("users", room.teacher))) return [];
        const [jobs, works] = await Promise.all([
          assignments(room, member),
          summaries(room, { student: member.id }),
        ]);
        const finished = new Set(
          works.filter((w) => w.submitted).map((w) => w.assignment + "/" + w.task),
        );
        return jobs
          .filter(
            (job) => !closed(job) && job.tasks.some((t) => !finished.has(job._id + "/" + t.id)),
          )
          .map((job) => ({
            href: "/clase/" + room.code,
            title: job.title,
            deadline: job.deadline || Infinity,
          }));
      }),
  );
  const next = tasks.flat().sort((a, b) => a.deadline - b.deadline)[0];
  return next ? { href: next.href, title: next.title } : null;
}
