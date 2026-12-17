import { examProgress } from "@/lib/learning/mocks";
import SearchForm from "next/form";
import { requestTime } from "@/lib/clock";
import Link from "@/components/SiteLink";
import { Action, Empty, Tag } from "../ui/Shared";
import Icon from "../ui/Icon";
import { fmt, stages, stageList, score, routeName, sectionLink } from "@/lib/learning/constants";
import { complete, stageResult, reviewQueue, comparable, dayKey } from "@/lib/learning/progress";
import { nextTask } from "@/lib/learning/plan";
import { permitted } from "@/lib/billing/access";
import { Begin } from "../learning/Controls";
import SelectField from "@/components/ui/SelectField";
function Week({ history, user }) {
  const day = dayKey(requestTime(), user.zone);
  const monday = new Date(day + "T12:00Z");
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const days = ["L", "M", "X", "J", "V", "S", "D"].map((label, i) => {
    const key = dayKey(+monday + i * 86400000, "UTC");
    return { key, label, done: history.some((a) => a.submitted && a.localDay === key) };
  });
  const count = days.filter((d) => d.done).length;
  return (
    <div className="panel grid content-between gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="h5">Esta semana</h2>
        <Icon name="calendar" className="text-secondary" />
      </div>
      <p className="h3">
        {count} de {user.goal} días
      </p>
      <div className="flex justify-between gap-1">
        {days.map((d) => (
          <span
            key={d.key}
            aria-label={d.key + (d.done ? " · con actividad" : " · sin actividad")}
            className="flex flex-col items-center gap-1.5 text-xs font-bold text-muted"
          >
            {d.label}
            <span
              className={
                "grid size-6 place-items-center rounded-full min-[440px]:size-8 " +
                (d.done
                  ? "bg-brand text-white"
                  : day === d.key
                    ? "border-2 border-secondary"
                    : "bg-background")
              }
            >
              {d.done ? <Icon name="check" size={15} /> : null}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
function Trend({ history, user }) {
  const rows = comparable(history);
  if (!rows.length) return null;
  const last = rows.at(-1);
  return (
    <div className="panel grid gap-4">
      <h2 className="h4">Evolución</h2>
      <p className="text-muted">
        {last.title} · {last.timed ? "Con reloj" : "Sin reloj"} · Últimos {rows.length} intentos
        comparables sin pistas
      </p>
      <div className="flex items-end gap-3 border-b border-line bg-background px-4 pt-4">
        {rows.map((r) => {
          const pct = Math.round((r.score.correct / r.score.total) * 100);
          return (
            <Link
              className="group flex min-w-0 flex-1 flex-col items-center gap-2 text-xs font-bold text-secondary"
              key={r._id}
              aria-label={fmt(r.submitted, user.zone) + " · " + score(r.score)}
              href={"/resultados/" + r._id}
            >
              <span className="hidden md:block">{pct}%</span>
              <svg
                role="presentation"
                viewBox="0 0 40 110"
                preserveAspectRatio="none"
                className="h-32 w-full max-w-16 fill-secondary group-hover:fill-primary"
              >
                <rect x={0} y={108 - pct} width={40} height={pct + 2} rx={4} />
              </svg>
            </Link>
          );
        })}
      </div>
      <details>
        <summary className="py-2 font-semibold text-secondary">Ver tabla de resultados</summary>
        <div className="overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Modo</th>
                <th>Aciertos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className="border-t border-line">
                  <td className="py-3">{fmt(r.submitted, user.zone)}</td>
                  <td>{r.repeat ? "Repetición" : "Primera vez"}</td>
                  <td>{score(r.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
export function Errors({ history, data, user, compact = false }) {
  const all = reviewQueue(history);
  const items = compact ? all.slice(0, 3) : all;
  if (!items.length)
    return compact ? null : (
      <Empty title="No tienes errores pendientes" href="/practicar" cta="Practicar">
        Cuando falles una pregunta, aparecerá aquí para que puedas repasarla.
      </Empty>
    );
  return (
    <div className="panel grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h4">Te conviene repasar</h2>
        <Begin small data={{ mode: "quick" }}>
          Repaso rápido
        </Begin>
      </div>
      {items.map((item) => {
        const t = data.lessons.find((t) => t.id === item.topic);
        const sibling =
          item.deck &&
          data.papers.find(
            (p) => p.deck === item.deck && p.id !== item.source && permitted(p, user),
          );
        return (
          <div
            key={item.key}
            className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4"
          >
            <div className="grid max-w-lg gap-1">
              <Link href={"/resultados/" + item.attempt} className="font-bold hover:text-secondary">
                {t?.title.en || item.label}
              </Link>
              <p className="body-small text-muted">
                {item.count} {item.count === 1 ? "error" : "errores"} ·{" "}
                {item.due <= requestTime()
                  ? "Para repasar hoy"
                  : "Próximo repaso el " + fmt(item.due, user.zone)}
              </p>
              {t && permitted(t, user) && (
                <Link
                  className="text-link text-sm"
                  href={"/gramatica/" + t.slug + "#" + item.block}
                >
                  {item.label === item.slug ? "Consultar regla" : item.label}
                </Link>
              )}
            </div>
            {["diagnostic", "review"].includes(
              history.find((a) => a._id === item.attempt)?.mode,
            ) ? (
              <Begin small data={{ mode: "review", attempt: item.attempt, question: item.id }}>
                Practicar de nuevo · 3
              </Begin>
            ) : sibling ? (
              <Begin small data={{ mode: "paper", slug: sibling.slug }}>
                {data.settings.studio?.improve || sibling.title}
              </Begin>
            ) : t && permitted(t, user) ? (
              <Begin small data={{ mode: "retry", topic: t.id, objective: item.objective }}>
                Practicar de nuevo
              </Begin>
            ) : (
              <Action variant="outline" size="small" href={"/resultados/" + item.attempt}>
                Ver intento
              </Action>
            )}
          </div>
        );
      })}
      {compact && (
        <Link className="text-link" href="/mi-cuenta/errores">
          Todos mis errores
        </Link>
      )}
    </div>
  );
}
export function Dashboard({ history, data, user, details = false, params }) {
  const plan = nextTask(history, data.lessons, user, data.settings);
  const submitted = history.filter((a) => a.submitted);
  const included = data.lessons.filter((t) => permitted(t, user));
  const filtered = details && params.todos ? data.lessons : included;
  const completed = filtered.filter((t) => complete(history, t.id)).length;
  const date = user.examDate
    ? Math.round(
        (Date.parse(user.examDate) - Date.parse(dayKey(requestTime(), user.zone))) / 86400000,
      )
    : null;
  return (
    <>
      <div className={"grid gap-5 " + (submitted.length ? "xl:grid-cols-[1.35fr_1fr]" : "")}>
        <div className="grid justify-items-start gap-4 rounded-panel bg-navy p-6 text-white md:p-8">
          <span className="flex items-center gap-2 text-sm font-bold text-tertiary">
            <Icon name="target" />
            Tu siguiente paso
          </span>
          <h2 className="h3">{plan.title}</h2>
          <p className="text-cloud">{plan.text}</p>
          <div className="mt-1 flex flex-wrap items-center gap-5">
            <Action href={plan.href} variant="gold">
              Continuar
            </Action>
            {date !== null && date >= 0 && (
              <span className="text-sm">
                {date === 0 ? "Examen hoy" : date + " días para el examen"}
              </span>
            )}
          </div>
        </div>
        {submitted.length > 0 && <Week history={history} user={user} />}
      </div>
      {!details && !submitted.length && (
        <div className="panel">
          <p className="text-muted">
            Al entregar tu primer ejercicio verás el progreso semanal, tus resultados y los errores
            que puedes repasar.
          </p>
        </div>
      )}
      {(details || submitted.length > 0) && (
        <>
          <div className="panel grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="h4">Temas completados</h2>
              <Tag>
                {completed} de {filtered.length}
              </Tag>
            </div>
            <progress aria-label="Temas completados" value={completed} max={filtered.length || 1} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="body-small text-muted">
                {submitted.length} intentos entregados ·{" "}
                {params.todos ? "Catálogo completo" : "Incluidos en tu plan"}
              </p>
              <Link
                className="text-link"
                href={
                  details && !params.todos ? "/mi-cuenta/progreso?todos=1" : "/mi-cuenta/progreso"
                }
              >
                {details ? (params.todos ? "Ver mi plan" : "Ver todos") : "Ver por tema"}
              </Link>
            </div>
            {details &&
              filtered.map((t) => (
                <details className="border-t border-line pt-3" key={t.id}>
                  <summary className="min-h-11 py-2 font-bold">
                    {t.title.en} ·{" "}
                    {stageList.filter((s) => stageResult(history, t.id, s).done).length}/4
                  </summary>
                  <div className="grid grid-cols-2 gap-2 py-3 sm:grid-cols-4">
                    {stageList.map((s) => {
                      const status = stageResult(history, t.id, s);
                      return (
                        <div
                          key={s}
                          className={
                            "grid gap-1 rounded-lg border-t-4 p-3 text-sm " +
                            (status.done ? "border-secondary bg-tint" : "border-line bg-background")
                          }
                        >
                          <strong>{stages[s]}</strong>
                          <span>
                            {status.done
                              ? score(status.latest)
                              : status.attempts
                                ? "En curso"
                                : "Pendiente"}
                          </span>
                          {status.done && <span>Mejor · {score(status.best)}</span>}
                          <span>{status.attempts} entregas</span>
                        </div>
                      );
                    })}
                  </div>
                  <Link className="text-link" href={"/gramatica/" + t.slug + "#practica"}>
                    Ir al tema
                  </Link>
                </details>
              ))}
          </div>
          <Errors history={history} data={data} user={user} compact />
          <Trend history={history} user={user} />
        </>
      )}
    </>
  );
}
export function History({ history, section, params, data, user }) {
  const mock = section === "simulacros";
  const exams = examProgress(data, history);
  const rows = history.filter(
    (a) =>
      (a.mode === "paper" && exams.parts.has(a.source)) === mock &&
      (!params.ruta || a.route === params.ruta) &&
      (!params.estado || !!a.submitted === (params.estado === "done")),
  );
  const pages = Math.ceil(rows.length / 8);
  const page = Math.max(1, Math.min(pages, parseInt(params.p, 10) || 1));
  const url = (i) => sectionLink(section) + "?" + new URLSearchParams({ ...params, p: String(i) });
  return (
    <>
      {mock &&
        !params.estado &&
        exams.partial
          .filter((exam) => !params.ruta || exam.profile.id === params.ruta)
          .map((exam) => (
            <Link
              key={exam.next.id}
              className="panel flex flex-wrap justify-between gap-3 p-4 font-bold"
              href={"/simulacros?ruta=" + exam.profile.id + "#" + exam.parts[0].id}
            >
              <span>
                {exam.profile.short} · {exam.title}
              </span>
              <span>
                {exam.completed}/{exam.parts.length} · {data.settings.listings.mocks.nextPaper}
              </span>
            </Link>
          ))}
      <SearchForm
        action={sectionLink(section)}
        key={url(1)}
        className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <SelectField
          name="ruta"
          label="Certificado"
          defaultValue={params.ruta}
          choices={{
            "": "Todos",
            unknown: "Aún no lo sé",
            ...Object.fromEntries(data.profiles.map((p) => [p.id, p.short])),
          }}
        />
        <SelectField
          name="estado"
          label="Estado"
          defaultValue={params.estado}
          choices={{ "": "Todos", done: "Entregado", open: "En curso" }}
        />
        <button className="btn btn-primary">Filtrar</button>
      </SearchForm>
      {!rows.length ? (
        <Empty
          title="No hay intentos para mostrar"
          href={mock ? "/simulacros" : "/practicar"}
          cta={mock ? "Ver simulacros" : "Practicar"}
        />
      ) : (
        rows.slice((page - 1) * 8, page * 8).map((a) => (
          <div key={a._id} className="panel flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="grid gap-2">
              <h2 className="h5">{a.title}</h2>
              <p className="body-small text-muted">
                {fmt(a.started, user.zone)} · {routeName(a.route, data.profiles)}
                {a.repeat ? " · Repetición" : ""}
                {a.usedHints ? " · Con pista" : ""}
              </p>
              {a.submitted && (
                <p className="body-small">
                  <strong>{score(a.score)}</strong> ·{" "}
                  {a.mode !== "offline" && Math.ceil((a.submitted - a.started) / 60000) + " min · "}
                  {a.score.blank} en blanco
                </p>
              )}
            </div>
            <Action
              href={(a.submitted ? "/resultados/" : "/intentos/") + a._id}
              size="small"
              variant="outline"
            >
              {a.submitted ? "Revisar" : "Continuar"}
            </Action>
          </div>
        ))
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3">
          {page > 1 && (
            <Action href={url(page - 1)} size="small" variant="outline" icon={null}>
              Anterior
            </Action>
          )}
          <span>
            {page} / {pages}
          </span>
          {page < pages && (
            <Action href={url(page + 1)} size="small">
              Siguiente
            </Action>
          )}
        </nav>
      )}
    </>
  );
}
