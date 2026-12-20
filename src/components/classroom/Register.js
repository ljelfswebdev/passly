import { activityTitle } from "@/lib/classroom/language";
import Link from "@/components/SiteLink";
import { register, totals } from "@/lib/classroom/work";
import { closed, released } from "@/lib/classroom/assignments";
import { dateTime } from "@/lib/classroom/time";
import { Command, NameForm, Print } from "./TeacherControls";
import { Tag } from "../ui/Shared";

function Result({ done, current, c, challenges }) {
  if (!done)
    return current ? (
      <Tag>
        {current.answered}/{current.questionsCount}
      </Tag>
    ) : (
      <span className="text-muted">—</span>
    );
  const { percent, review, correct, total } = totals([done]);
  const tone = !total
    ? "grey"
    : correct / total >= 0.7
      ? "green"
      : correct / total >= 0.5
        ? "gold"
        : "red";
  return (
    <div className="grid justify-items-start gap-1">
      <span className={"register-mark mark-" + tone}>{total ? percent : c.manualReview}</span>
      {total > 0 && (
        <small>
          {correct}/{total}
        </small>
      )}
      {total > 0 && review > 0 && (
        <small>
          {c.manualReview} · {review}
        </small>
      )}
      {done.independent && challenges && (
        <small>{c.lang === "en" ? challenges.transferEn : challenges.transfer}</small>
      )}
      {done.missedSkills?.length > 0 && (
        <small>
          {done.missedSkills
            .map((key) => (c.lang === "en" ? key : challenges?.[key] || key))
            .join(", ")}
        </small>
      )}
      {current && !current.submitted && <small>{c.progress}</small>}
    </div>
  );
}

export default function Register({ room, assignment: row, works, copy: c, challenges }) {
  const rows = register(room, row, works);
  const complete = rows.filter((r) => r.completed === row.tasks.length).length;
  const summary = totals(rows.flatMap((r) => r.cells.map((cell) => cell.done)));
  const common = { room: room._id, assignment: row._id };
  const mistakes = new Map();
  for (const { cells } of rows) {
    cells.forEach(({ done }, task) => {
      // Mystery turns are personalised, so the same number can cover different skills.
      const labels = done?.missedSkills || done?.wrong?.map((index) => index + 1) || [];
      for (const label of labels) {
        const key = activityTitle(row.tasks[task].title, c) + " · " + label;
        mistakes.set(key, (mistakes.get(key) || 0) + 1);
      }
    });
  }
  const base = "/profesores/" + room._id + "?tarea=" + row._id;
  return (
    <>
      <div className="panel grid min-w-0 gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="h3 wrap-anywhere">{row.title}</h2>
          <Tag tone={closed(row) ? "grey" : "green"}>{closed(row) ? c.closed : c.openStatus}</Tag>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-muted">
          <span>{dateTime(row.created, c.lang)}</span>
          {row.deadline && (
            <span>
              {c.deadline} · {dateTime(row.deadline, c.lang)}
            </span>
          )}
          <span>{released(row) ? c.released : c[row.feedback]}</span>
          {row.retries && <span>{c.retry}</span>}
        </div>
        <div className="flex flex-wrap gap-3 print:hidden">
          <Command
            endpoint="assignment"
            values={{ ...common, action: closed(row) ? "open" : "close" }}
          >
            {closed(row) ? c.openTask : c.closeTask}
          </Command>
          {!released(row) && (
            <Command endpoint="assignment" values={{ ...common, action: "release" }}>
              {c.release}
            </Command>
          )}
          <a
            className="btn btn-small btn-primary"
            href={"/api/classes/export?" + new URLSearchParams(common)}
            download
          >
            {c.exportCsv}
          </a>
          <Print label={c.print} />
        </div>
        <details className="print:hidden">
          <summary className="cursor-pointer text-sm font-bold text-secondary">
            {c.duplicate}
          </summary>
          <div className="mt-3">
            <NameForm copy={c} {...common} initial={row.title} />
          </div>
        </details>
        {challenges && row.tasks.some((t) => t.path === "boost") && (
          <p className="quest-note">
            {c.lang === "en" ? challenges.transferEn : challenges.transfer} ·{" "}
            {rows.filter((r) => r.cells.some((cell) => cell.done?.independent)).length}/
            {rows.length}
          </p>
        )}
        <div className="grid grid-cols-3 gap-2">
          {[
            [c.students, rows.length],
            [c.completed, complete + "/" + rows.length],
            [c.average, summary.percent],
          ].map(([label, value]) => (
            <div key={label} className="grid gap-1 rounded-xl bg-tint p-3 sm:p-5">
              <span className="text-xs font-bold wrap-anywhere text-muted">{label}</span>
              <strong className="text-xl tabular-nums sm:text-3xl">{value}</strong>
            </div>
          ))}
        </div>
        <h3 className="h4">{c.register}</h3>
        {rows.length === 0 && <p>{c.emptyRegister}</p>}
        <div className="overflow-x-auto">
          <table className="register-table" aria-label={row.title}>
            <thead>
              <tr>
                <th scope="col">{c.student}</th>
                {row.tasks.map((task, index) => (
                  <th key={task.id} scope="col">
                    {index + 1}. {activityTitle(task.title, c)}
                  </th>
                ))}
                <th scope="col">{c.average}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ student, cells, score }) => (
                <tr key={student.id}>
                  <th scope="row">
                    <Link className="text-link" href={base + "&alumno=" + student.id}>
                      {student.name}
                    </Link>
                  </th>
                  {cells.map(({ done, current }, i) => (
                    <td key={row.tasks[i].id}>
                      <Result
                        challenges={challenges}
                        done={done}
                        current={current && { ...current, questionsCount: row.tasks[i].count }}
                        c={c}
                      />
                    </td>
                  ))}
                  <td className="font-bold">{score.percent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted">
          {c.registerNote} <span className="print:hidden">{c.updated}.</span>
        </p>
      </div>
      {!!mistakes.size && (
        <div className="panel grid gap-3">
          <h3 className="h4">{c.mistakes}</h3>
          {[...mistakes]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => (
              <p
                key={name}
                className="flex items-center justify-between gap-4 border-t border-line pt-3"
              >
                <span>{name}</span>
                <Tag tone="gold">{count}</Tag>
              </p>
            ))}
        </div>
      )}
    </>
  );
}
