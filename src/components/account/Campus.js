import ChallengeCard from "@/components/learning/ChallengeCard";
import { examProgress } from "@/lib/learning/mocks";
import Offline from "./Offline";
import { coachControls } from "@/lib/learning/coach-labels";
import Insights, { Setup } from "./Insights";
import Daily from "./Daily";
import { studyPlan } from "@/lib/learning/study";
import { upcoming } from "@/lib/classroom/homework";
import Link from "@/components/SiteLink";
import Image from "next/image";
import { Action } from "../ui/Shared";
import Icon from "../ui/Icon";
import { requestTime } from "@/lib/clock";
import { planName, membership, permitted } from "@/lib/billing/access";
import { stageList, sectionLink, routeName } from "@/lib/learning/constants";
import { stageResult, reviewQueue } from "@/lib/learning/progress";
import { studyWeek } from "@/lib/learning/week";
import { nextTask } from "@/lib/learning/plan";
import { StudyTimer } from "./StudyTimer";
import { Planner } from "./Planner";
export default async function Campus({ history, user, data }) {
  const now = requestTime();
  const week = studyWeek(history, user, now);
  const plans =
    data.settings.studio &&
    Object.fromEntries(
      [5, 15, 30].map((minutes) => [minutes, studyPlan(data, user, history, now, minutes)]),
    );
  const plan = nextTask(history, data.lessons, user, data.settings);
  const exams = examProgress(data, history);
  const remain = user.examDate
    ? Math.round((Date.parse(user.examDate) - Date.parse(week.today)) / 86400000)
    : null;
  const profile = data.profiles.find((p) => p.id === user.route);
  const topics = data.lessons
    .filter((t) => !profile || t.routes.includes(profile.id))
    .filter((t) => permitted(t, user))
    .map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title.en,
      stages: stageList.filter((s) => stageResult(history, t.id, s).done).length,
      time: history.find((a) => a.topic === t.id)?.started || 0,
    }))
    .sort((a, b) => b.time - a.time);
  const isDraft = plan.href.startsWith("/intentos/");
  return (
    <>
      <div className="overflow-hidden rounded-panel bg-navy text-white shadow-lift">
        <div className="campus-banner relative isolate grid content-center gap-4">
          <Image
            src={data.settings.member.cover?.url || "/cambridge.webp"}
            alt=""
            fill
            sizes="(max-width: 1360px) 100vw, 1280px"
            className="absolute inset-0 -z-20 object-cover object-[72%_38%]"
            preload
          />
          <div className="campus-shade absolute inset-0 -z-10" />
          <div className="border-l-4 border-tertiary pl-4 sm:pl-5">
            <p className="mb-2 text-xs font-extrabold tracking-widest text-tertiary uppercase">
              {week.days.find((d) => d.key === week.today).full}
            </p>
            <h1 className="max-w-[18ch]">Hola, {user.name.split(" ")[0]}</h1>
          </div>
          <dl className="flex flex-wrap gap-x-5 gap-y-3 text-sm sm:gap-x-10">
            {[
              ["Racha", week.streak + (week.streak === 1 ? " día" : " días")],
              ["Esta semana", week.sessions + (week.sessions === 1 ? " sesión" : " sesiones")],
              remain !== null && remain >= 0
                ? [
                    "Examen",
                    remain === 0 ? "Hoy" : "En " + remain + (remain === 1 ? " día" : " días"),
                  ]
                : ["Objetivo", routeName(user.route, data.profiles)],
            ].map(([label, value]) => (
              <div key={label} className="border-b-2 border-tertiary pb-1.5">
                <dt className="text-[.67rem] font-bold tracking-[.1em] text-cloud uppercase">
                  {label}
                </dt>
                <dd className="font-extrabold sm:text-lg">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 bg-night px-5 py-5 md:px-9">
          <div className="grid max-w-2xl gap-1">
            <p className="text-xs font-extrabold tracking-widest text-tertiary uppercase">
              Tu siguiente paso
            </p>
            <h2 className="h4">{plan.title}</h2>
            <p className="text-sm text-cloud">{plan.text}</p>
          </div>
          <Action href={plan.href} variant="gold">
            {isDraft
              ? "Continuar intento"
              : plan.href === "/diagnostico"
                ? "Empezar diagnóstico"
                : "Seguir estudiando"}
          </Action>
        </div>
      </div>
      <ChallengeCard history={history} user={user} route={user.route} />
      {data.settings.studio && <Setup data={data} user={user} />}
      {data.settings.studio && (
        <Daily
          initial={user.studyMinutes || 15}
          copy={data.settings.studio}
          homework={await upcoming(user)}
          plans={plans}
        />
      )}
      <nav className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Accesos rápidos">
        {[
          ["ejercicios", "pencil", "Ejercicios terminados", exams.activities],
          ["simulacros", "paper", "Simulacros terminados", exams.complete.length],
          ["errores", "repeat", "Errores pendientes", reviewQueue(history).length],
          ["guardados", "bookmark", "Temas guardados", user.bookmarks.length],
        ].map(([id, icon, title, n]) => (
          <Link key={id} href={sectionLink(id)} className="campus-stat group">
            <span className="flex items-center justify-between gap-2 text-tertiary">
              <Icon name={icon} size={22} />
              <Icon
                name="chevron"
                className="text-cloud transition-transform group-hover:translate-x-1"
                size={18}
              />
            </span>
            <span className="grid gap-1">
              <span className="text-2xl font-extrabold leading-none tabular-nums">{n}</span>
              <span className="text-sm leading-tight font-semibold text-cloud">{title}</span>
            </span>
          </Link>
        ))}
      </nav>
      {data.settings.studio && (
        <Insights
          {...{ data, user, history, now, week, topics, exams }}
          next={plans[user.studyMinutes || 15][0]}
        />
      )}
      {data.settings.studio && (
        <Offline
          copy={coachControls(data.settings.studio)}
          choices={Object.fromEntries(
            data.lessons
              .filter(
                (t) =>
                  t.access === "free" &&
                  (!profile || t.routes.includes(profile.id)) &&
                  t.formats?.includes("single"),
              )
              .map((t) => [t.id, t.title.en + " · " + (t.level || t.module)]),
          )}
        />
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.25fr_1fr_.85fr]">
        <Planner week={week} goal={user.goal} />
        <div className="panel grid content-start gap-4 p-5 xl:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="h5 flex items-center gap-2">
              <Icon name="chart" className="text-secondary" />
              Progreso por tema
            </h2>
            <Link href="/mi-cuenta/progreso" className="text-link text-sm">
              Ver todo
            </Link>
          </div>
          {topics.slice(0, 4).map((t) => (
            <Link
              href={"/practicar/" + t.slug}
              key={t.id}
              className="grid gap-2 py-1 text-sm font-semibold hover:text-secondary"
            >
              <span className="flex justify-between gap-2">
                <span lang="en">{t.title}</span>
                <span className="shrink-0 text-muted">{t.stages}/4 niveles</span>
              </span>
              <progress value={t.stages} max="4" aria-label={t.title} />
            </Link>
          ))}
          <p className="text-sm text-muted">
            {topics.filter((t) => t.stages === 4).length} de {topics.length} temas completados ·{" "}
            {planName(membership(user)) || "Gratis"}
          </p>
        </div>
        <StudyTimer />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/como-practicar" className="text-link inline-flex items-center gap-2">
          <Icon name="bulb" />
          Cómo hacer cada ejercicio
        </Link>
        {profile && (
          <Action href={"/certificados/" + profile.id} size="small">
            {profile.short}
          </Action>
        )}
        <Action
          variant="outline"
          href={profile ? "/practicar?ruta=" + profile.id : "/practicar"}
          size="small"
        >
          Elegir ejercicio
        </Action>
      </div>
    </>
  );
}
