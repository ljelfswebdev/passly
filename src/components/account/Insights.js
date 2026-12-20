import Link from "@/components/SiteLink";
import Icon from "../ui/Icon";
import { Begin } from "../learning/Controls";
import { Form } from "./Forms";
import SelectField from "../ui/SelectField";
import { fmt, score } from "@/lib/learning/constants";
import { coachControls } from "@/lib/learning/coach-labels";
import {
  earnedCertificates,
  familySummary,
  priorities,
  readiness,
  weeklyReport,
} from "@/lib/learning/insights";
import { owned } from "@/lib/learning/attempts";
import { correction } from "@/lib/learning/assessment";
import { permitted } from "@/lib/billing/access";

export function Setup({ data, user }) {
  const studio = data.settings.studio;
  const c = coachControls(studio);
  return (
    <details className="panel p-5" open={!user.planConfigured && !user.studyMinutes}>
      <summary className="h5 cursor-pointer">{c.setup}</summary>
      <div className="mt-4">
        <Form path="auth/study-plan" label={c.savePlan} reload="hoy">
          <div className="grid items-end gap-4 md:grid-cols-3">
            <SelectField
              name="route"
              label={studio.level}
              defaultValue={user.route}
              choices={{
                unknown: "Aún no lo sé",
                ...Object.fromEntries(data.profiles.map((p) => [p.id, p.short])),
              }}
            />
            <SelectField
              name="studyMinutes"
              label={studio.time}
              defaultValue={String(user.studyMinutes || 15)}
              choices={{ 5: "5 min", 15: "15 min", 30: "30 min" }}
            />
            <label className="field">
              {c.date}
              <input type="date" name="examDate" defaultValue={user.examDate || ""} />
            </label>
          </div>
        </Form>
      </div>
    </details>
  );
}

function Family({ summary, c, studio }) {
  if (!summary) return null;
  return (
    <div className="panel grid gap-4 border-l-4 border-secondary p-5">
      <h2 className="h4">
        {c.family} · {summary.title}
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [c.sessions, summary.sessions],
          [c.thisWeek, summary.week.days + "/" + summary.goal + " · " + c.activeDays],
          [
            c.milestones,
            summary.week.days >= summary.goal ? c.weeklyGoal : summary.sessions ? c.first : "—",
          ],
        ].map(([label, value]) => (
          <div key={label} className="grid gap-1 rounded-xl bg-tint p-3">
            <span className="text-sm font-bold text-secondary">{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <Link className="text-link" href={"/juniors?ruta=" + summary.route + "#familias"}>
        {c.family} · {summary.title} →
      </Link>
      {summary.next && (
        <Link className="text-link" href={summary.next.href}>
          {studio.practice} · {summary.next.title} →
        </Link>
      )}
    </div>
  );
}

function Weekly({ report, c, next }) {
  const { current, prior, start, today } = report;
  const columns = [
    [c.activeDays, "days"],
    [c.sessions, "sessions"],
    [c.accuracy, "percent"],
  ];
  return (
    <div className="panel grid content-start gap-4 p-5">
      <h2 className="h4">{c.weekly}</h2>
      <p className="text-sm text-muted">
        {fmt(Date.parse(start))} – {fmt(Date.parse(today))}
      </p>
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className="py-2">
              {c.weekly}
            </th>
            <th scope="col">{c.lastWeek}</th>
            <th scope="col">{c.thisWeek}</th>
          </tr>
        </thead>
        <tbody>
          {columns.map(([label, key]) => (
            <tr key={key} className="border-t border-line">
              <th scope="row" className="py-3">
                {label}
              </th>
              {[prior, current].map((week, index) => (
                <td key={index}>
                  {key === "percent"
                    ? week.total
                      ? week.percent + "% · " + week.correct + "/" + week.total
                      : "—"
                    : week[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {next && (
        <Link className="text-link" href="#hoy">
          {c.priority} · {next.title} →
        </Link>
      )}
    </div>
  );
}

function Readiness({ data, history, route, c }) {
  const { studio, listings, diagnosticPage } = data.settings;
  const profile = data.profiles.find((p) => p.id === route);
  const skills = {
    diagnostic: diagnosticPage.label,
    grammar: listings.grammar.title,
    reading: listings.mocks.skillReading,
    listening: listings.mocks.skillListening,
    "use-of-english": listings.mocks.skillUse,
    vocabulary: studio.vocabulary,
    support: studio.support,
  };
  const rows = readiness(data, history, route);
  const spread = rows.length > 1 && rows[0].percent !== rows.at(-1).percent;
  return (
    <div className="panel grid content-start gap-4 p-5">
      <h2 className="h4">
        {c.readiness} · {profile?.short || c.general}
      </h2>
      {rows.length === 0 && (
        <Link className="text-link" href={profile ? "/simulacros?ruta=" + route : "/diagnostico"}>
          {c.noEvidence} · {studio.practice} →
        </Link>
      )}
      {rows.map((row, index) => {
        const label = row.category
          .split("/")
          .map((key) => skills[key])
          .join(" + ");
        const marker =
          spread && (index === 0 ? c.priority : index === rows.length - 1 ? c.strengths : null);
        return (
          <div key={row.category} className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
              <b>{label}</b>
              <span>
                {row.correct}/{row.total} · {row.percent}%
              </span>
            </div>
            <progress className="w-full" aria-label={label} max={row.total} value={row.correct} />
            {marker && <span className="text-xs font-bold text-secondary">{marker}</span>}
          </div>
        );
      })}
      <p className="text-sm text-muted">
        {c.evidence}. {studio.scale}
      </p>
    </div>
  );
}

async function Recurring({ items, user, c }) {
  const rows = await Promise.all(
    items.map(async (item) => {
      const a = await owned(item.attempt, user._id, user);
      if (!permitted(a, user)) return null;
      const q = a.questions.find((question) => question.id === item.id);
      if (!q) return null;
      const detail = correction(q, a.answers[q.id]);
      return (
        <div key={item.key} className="grid gap-3 border-t border-line pt-4">
          <h3 className="h5">
            {item.title} · {item.count}×
          </h3>
          <p>{detail.reason || detail.feedback.es}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Begin small data={item.request}>
              {c.priority} · 3
            </Begin>
            <Link className="text-link" href={"/resultados/" + item.attempt + "#correccion"}>
              Ver intento
            </Link>
          </div>
        </div>
      );
    }),
  );
  return (
    <div className="panel grid gap-4 p-5">
      <h2 className="h4">{c.recurring}</h2>
      {rows}
    </div>
  );
}

function Milestones({ c, history, week, topics, exams, user, data }) {
  const done = history.filter((a) => a.submitted);
  const best = done
    .filter((a) => !a.usedHints && a.score?.total >= 5 && a.score.correct > 0)
    .sort(
      (a, b) =>
        b.score.correct / b.score.total - a.score.correct / a.score.total ||
        b.score.total - a.score.total,
    )[0];
  const completed = topics.filter((t) => t.stages === 4);
  return (
    <div className="panel grid gap-4 p-5">
      <h2 className="h4 flex items-center gap-2">
        <Icon name="star" />
        {c.milestones}
      </h2>
      <div className="flex flex-wrap gap-3">
        {[
          done.length > 0 && c.first,
          week.active >= user.goal && c.weeklyGoal,
          exams.complete.length > 0 && "Simulacros · " + exams.complete.length,
          completed.length > 0 && "Temas · " + completed.length,
        ]
          .filter(Boolean)
          .map((label) => (
            <span
              key={label}
              className="rounded-lg bg-tint px-3 py-2 text-sm font-bold text-secondary"
            >
              {label}
            </span>
          ))}
      </div>
      {best && (
        <Link className="text-link" href={"/resultados/" + best._id}>
          {c.best} · {best.title} · {score(best.score)}
        </Link>
      )}
      {earnedCertificates(data, history).map((award) => (
        <Link
          key={award.id}
          className="text-link"
          href={"/mi-cuenta/logros?" + award.kind + "=" + award.id}
        >
          {c.certificate} · {award.title} →
        </Link>
      ))}
    </div>
  );
}

export default function Insights({ data, user, history, now, week, topics, exams, next }) {
  const studio = data.settings.studio;
  const c = coachControls(studio);
  const recurring = priorities(data, history, user, now)
    .filter((item) => item.count > 1)
    .slice(0, 3);
  const family = familySummary(data, history, user, now);
  return (
    <>
      <Family summary={family} c={c} studio={studio} />
      {history.some((a) => a.submitted) && (
        <>
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <Readiness data={data} history={history} route={user.route} c={c} />
            <Weekly report={weeklyReport(history, now, user.zone)} c={c} next={next} />
          </div>
          {recurring.length > 0 && <Recurring items={recurring} user={user} c={c} />}
          <Milestones {...{ c, history, week, topics, exams, user, data }} />
        </>
      )}
    </>
  );
}
