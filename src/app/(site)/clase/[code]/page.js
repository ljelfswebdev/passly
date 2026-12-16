import { trialAllowed, trialSettings } from "@/lib/trial";
import { redirect } from "next/navigation";
import { shortName } from "@/lib/classroom/identity";
import { siteFields } from "@/lib/admin/site";
import { Section, Tag, Action } from "@/components/ui/Shared";
import { Join, StudentAction } from "@/components/classroom/Student";
import { assignments, closed } from "@/lib/classroom/assignments";
import { classSession } from "@/lib/classroom/session";
import { summaries, latest, totals } from "@/lib/classroom/work";
import { dateTime } from "@/lib/classroom/time";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function Page({ params }) {
  const { code } = await params;
  if (!(await trialAllowed())) redirect("/pruebas?next=" + encodeURIComponent("/clase/" + code));
  const [{ room, student, account }, { classroom: c }] = await Promise.all([
    classSession(code, true),
    siteFields(),
  ]);
  if (!room || !student)
    return (
      <Section layout="mx-auto grid max-w-lg gap-5">
        <div className="panel grid gap-5">
          <Tag>
            {c.code} · {code}
          </Tag>
          <h1 className="h3">{room?.name || c.unavailable}</h1>
          {room ? (
            <Join code={code} copy={c} account={account ? shortName(account.name) : null} />
          ) : (
            <Action href="/clase">{c.studentCta}</Action>
          )}
        </div>
      </Section>
    );
  const [tasks, works] = await Promise.all([
    assignments(room),
    summaries(room, { student: student.id }),
  ]);
  return (
    <Section spacing="small" layout="mx-auto grid min-w-0 max-w-4xl gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Tag>{student.name}</Tag>
          <h1 className="h2 mt-3 wrap-anywhere">{room.name}</h1>
        </div>
        {account ? (
          <Action href="/mi-cuenta/clases" variant="outline">
            {c.myClasses}
          </Action>
        ) : (
          <div className="flex flex-wrap gap-4 text-sm">
            <a href={"/api/classroom/" + code + "/export"} className="text-link" download>
              {c.dataDownload}
            </a>
            {!(await trialSettings()).limited && (
              <StudentAction code={code}>{c.leave}</StudentAction>
            )}
          </div>
        )}
      </div>
      {!tasks.length && <p className="panel">{c.emptyAssignments}</p>}
      {tasks.map((row) => {
        const own = works.filter((w) => w.assignment === row._id);
        const done = row.tasks.map((t) => latest(own, student.id, t.id, true)).filter(Boolean);
        const locked = closed(row);
        return (
          <article className="panel grid min-w-0 gap-4" key={row._id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="h4 wrap-anywhere">{row.title}</h2>
              <Tag tone={locked ? "grey" : "green"}>{locked ? c.closed : c.openStatus}</Tag>
            </div>
            {row.deadline && (
              <p>
                {c.deadline} · {dateTime(row.deadline)}
              </p>
            )}
            <p className="text-muted">
              {c.completed} · {done.length}/{row.tasks.length} · {totals(done).percent}
            </p>
            <progress
              aria-label={row.title}
              className="w-full"
              max={row.tasks.length}
              value={done.length}
            />
            {row.tasks.map((task) => {
              const last = latest(own, student.id, task.id);
              const graded = latest(own, student.id, task.id, true);
              return (
                <div
                  className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4"
                  key={task.id}
                >
                  <div className="grid gap-1">
                    <strong>{task.title}</strong>
                    <span className="text-sm text-muted">
                      {last?.submitted ? totals([last]).percent : last ? c.progress : c.pending} ·{" "}
                      {last?.answered || 0}/{task.count}
                      {last?.score?.review > 0 && " · " + c.manualReview}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {graded && (
                      <Action
                        size="small"
                        variant="outline"
                        href={"/clase/" + code + "/" + graded._id}
                      >
                        {c.results}
                      </Action>
                    )}
                    {!locked && (!last?.submitted || row.retries) && (
                      <StudentAction
                        code={code}
                        assignment={row._id}
                        task={task.id}
                        retry={!!last?.submitted}
                      >
                        {last?.submitted ? c.retryTask : last ? c.continueTask : c.start}
                      </StudentAction>
                    )}
                  </div>
                </div>
              );
            })}
          </article>
        );
      })}
    </Section>
  );
}
