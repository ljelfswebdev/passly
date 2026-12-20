import { memberships } from "@/lib/classroom/identity";
import { assignments } from "@/lib/classroom/assignments";
import { summaries } from "@/lib/classroom/work";
import { CodeForm } from "./Student";
import { Action, Tag } from "../ui/Shared";
import { isTeacher } from "@/lib/billing/access";
import { store } from "@/lib/db";

export default async function MyClasses({ user, copy: c }) {
  const rooms = await memberships(user._id);
  return (
    <div className="grid min-w-0 gap-5 md:grid-cols-2">
      <div className="panel grid gap-3">
        <p>{c.studentHelp}</p>
        <CodeForm copy={c} />
      </div>
      {rooms.map(async (room) => {
        const student = room.students.find((s) => s.account === user._id);
        const [tasks, works, teacher] = await Promise.all([
          assignments(room, student),
          summaries(room, { student: student.id }),
          store().get("users", room.teacher),
        ]);
        const done = new Set(
          works.filter((w) => w.submitted).map((w) => w.assignment + "/" + w.task),
        );
        return (
          <article key={room._id} className="panel grid justify-items-start gap-3">
            <Tag>{student.name}</Tag>
            <h2 className="h4 wrap-anywhere">{room.name}</h2>
            <p>
              {c.completed} · {done.size}/{tasks.reduce((n, row) => n + row.tasks.length, 0)}
            </p>
            {room.archived || !isTeacher(teacher) ? (
              <Tag tone="grey">{c.closed}</Tag>
            ) : (
              <Action href={"/clase/" + room.code}>{c.join}</Action>
            )}
          </article>
        );
      })}
    </div>
  );
}
