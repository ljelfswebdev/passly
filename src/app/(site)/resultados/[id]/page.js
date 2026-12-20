import { weakQuestion } from "@/lib/learning/recovery";
import { guidance } from "@/lib/learning/progression";
import { examLevels } from "@/lib/learning/challenge-fields";
import { siteDocument } from "@/lib/admin/site";
import { playCopy } from "@/lib/learning/junior-copy";
import Recap from "@/components/juniors/Recap";
import { isJunior } from "@/lib/learning/juniors";
import ExamVocabulary from "@/components/learning/ExamVocabulary";
import { nextSeries } from "@/lib/learning/study";
import { mockExams } from "@/lib/learning/mocks";
import { redirect, notFound } from "next/navigation";
import Link from "@/components/SiteLink";
import Image from "next/image";
import { questionImageAlt } from "@/lib/learning/exercises";
import Listening from "@/components/learning/Listening";
import { publicCatalogue } from "@/lib/auth";
import { session } from "@/lib/auth";
import { owned } from "@/lib/learning/attempts";
import { correction, marks } from "@/lib/learning/assessment";
import { permitted } from "@/lib/billing/access";
import { score, stages } from "@/lib/learning/constants";
import { Section, Tag, Action, Head } from "@/components/ui/Shared";
import { Begin } from "@/components/learning/Controls";
import Checklist from "@/components/learning/Checklist";
import { answered, promptLang } from "@/lib/learning/exercises";
import Feedback from "@/components/learning/Feedback";
import { Report } from "@/components/learning/Player";
export const metadata = { title: "Resultados", robots: { index: false, follow: false } };
export default async function Page({ params, searchParams }) {
  const [{ id }, { owner, user }] = await Promise.all([params, session()]);
  let a;
  try {
    a = await owned(id, owner, user);
  } catch (e) {
    if (e.status === 404) notFound();
    throw e;
  }
  if (!a.submitted) redirect("/intentos/" + id);
  const access = permitted(a, user);
  const {
    settings: { instructions, listings, studio, juniors, challenges: copy },
    lessons,
    papers,
    profiles,
  } = await publicCatalogue();
  const profile = profiles.find((p) => p.id === a.route);
  const exam =
    a.mode === "paper" &&
    mockExams(profiles, papers).find((group) => group.parts.some((p) => p.id === a.source));
  const nextPaper = exam && exam.parts[exam.parts.findIndex((p) => p.id === a.source) + 1];
  const source = papers.find((p) => p.id === a.source);
  const advice = guidance({ ...a, mock: a.mock || source?.mock }, lessons, user, copy, true);
  const weak = advice && !advice.advance ? weakQuestion(a) : null;
  const alternative =
    !advice &&
    a.mode === "paper" &&
    source &&
    studio &&
    access &&
    nextSeries(
      source,
      papers.filter((p) => permitted(p, user)),
    );
  const diagnostic = ["diagnostic", "review"].includes(a.mode);
  const firstMiss = diagnostic && a.questions.find((q) => !correction(q, a.answers[q.id]).correct);
  const lessonFor = (q) => lessons.find((lesson) => lesson.id === q.topicId);
  function retry(q, short = false) {
    const topic = lessonFor(q);
    if (diagnostic) return { mode: "review", attempt: id, question: q.id };
    if (!permitted(topic, user)) return null;
    return { mode: "retry", topic: q.topicId, objective: q.objective, short };
  }
  const s = a.score;
  const focus = a.mode === "focus" && a.topic && a.format;
  const nextLevel = focus && { easy: "medium", medium: "hard" }[a.stage];
  const second =
    a.mode === "lesson" && a.part === 0 && a.score.total === 5 && a.stage !== "selfTest";
  const review = (await searchParams).ver;
  if (a.casual && access && !review && juniors) {
    const site = await siteDocument();
    const chapters = site.adventures?.levels?.[a.route];
    const stop = a.story?.stop + 1;
    const next = chapters?.[stop] && { title: chapters[stop].title, stop };
    return (
      <Recap
        attempt={a}
        copy={playCopy(site)}
        juniors={juniors}
        studio={studio}
        next={next}
        alternative={alternative}
      />
    );
  }
  const filters = [
    ["todas", "Todas", () => true],
    [
      "fallos",
      "Errores",
      (q) =>
        !q.checklist &&
        answered(q, a.answers[q.id]) &&
        !a.results.find((r) => r.id === q.id)?.correct,
    ],
    ["blanco", "En blanco", (q) => !q.checklist && !answered(q, a.answers[q.id])],
    ["marcadas", "Marcadas", (q) => a.flags[q.id]],
  ];
  const filter = filters.find((f) => f[0] === review) || filters[0];
  const groups = [...new Set(a.questions.map((q) => q.group || q.slug))];
  return (
    <Section layout="mx-auto grid max-w-[970px] gap-6">
      <Head label="Resultados" title={a.title} />
      {a.challenge && copy && access && (
        <div className="exam-quest lg:!grid-cols-1">
          <strong className="quest-caption">
            ✓ {copy.won} · {s.correct}/{s.total}
          </strong>
          <h2 className="h4" lang="en">
            {a.questions.at(-1).outcome}
          </h2>
          <p>{copy.intro}</p>
          <Link className="btn btn-primary justify-self-start" href={"/practicar?ruta=" + a.route}>
            {copy.return}
          </Link>
        </div>
      )}
      {advice && (
        <div className="panel grid gap-4" id="refuerzo">
          <h2 className="h4">{advice.title}</h2>
          <p>{advice.text}</p>
          {weak && (
            <>
              {a.mode === "paper" && <p>{copy.recoverHelp}</p>}
              <strong>
                {copy.example}
                {weak.group && " · " + weak.group}
              </strong>
              {weak.hasAudio && (
                <Listening
                  attempt={id}
                  question={weak.id}
                  labels={instructions}
                  studio={studio}
                  cue={weak.cue}
                  transcript={weak.transcript}
                />
              )}
              {weak.passage && (
                <details>
                  <summary>Consultar texto</summary>
                  <p className="whitespace-pre-line" lang="en">
                    {weak.passage}
                  </p>
                </details>
              )}
              <p className="whitespace-pre-line">{weak.prompt}</p>
              <Feedback review c={correction(weak, a.answers[weak.id])} />
            </>
          )}
          <div className="justify-self-start">
            <Begin data={advice.request} gold>
              {advice.advance ? copy.train : copy.repair}
            </Begin>
          </div>
        </div>
      )}
      {access && firstMiss && (
        <div className="panel grid gap-3 border-l-4 border-secondary p-5">
          <h2 className="h4">
            {studio?.due || "Repaso"} · {lessonFor(firstMiss)?.title.en || a.title}
          </h2>
          <p lang={promptLang(firstMiss)} className="font-bold">
            {firstMiss.prompt}
          </p>
          <Feedback review c={correction(firstMiss, a.answers[firstMiss.id])} />
          <div className="justify-self-start">
            <Begin data={retry(firstMiss)} gold>
              {studio?.practice || "Practicar de nuevo"} · {Math.min(3, a.questions.length)}
            </Begin>
          </div>
        </div>
      )}
      {alternative && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <b>{studio.improve}</b>
            <p>{alternative.title}</p>
          </div>
          <Begin small data={{ mode: "paper", slug: alternative.slug }}>
            {studio.practice}
          </Begin>
        </div>
      )}
      {source?.deck &&
        studio &&
        access &&
        ["vocabulary", "dictation", "recall"].includes(source.training) && (
          <Link className="text-link" href={"/vocabulario?tema=" + source.deck}>
            {studio.cards} →
          </Link>
        )}
      <div className="motion-card grid gap-6 rounded-panel bg-navy p-6 text-white md:p-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-cloud">Preguntas objetivas</span>
            <p className="h2 mt-2">{score(s)}</p>
            {studio && s.maximum && (
              <div className="mt-3 grid max-w-md gap-1">
                <strong>
                  {studio.points} · {s.earned}/{s.maximum}
                </strong>
                <p className="text-sm text-cloud">{studio.scale}</p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-4 text-center text-sm md:gap-8">
            {[
              [s.correct, "Aciertos"],
              [s.incorrect, "Errores"],
              [s.blank, "En blanco"],
            ].map(([n, t]) => (
              <div key={t}>
                <strong className="h3 mb-1 block">{n}</strong>
                {t}
              </div>
            ))}
          </div>
        </div>
        <p className="body-small text-cloud">
          {a.mode !== "offline" &&
            (a.pendingAudioSeconds ? 0 : Math.ceil((a.submitted - a.started) / 60000)) + " min · "}
          {a.timed ? "Con cronómetro" : "Sin cronómetro"}
          {a.usedHints ? " · Con pistas" : ""}
          {a.repeat ? " · Con repeticiones" : ""}
          {s.review > 0 && " · Autoevaluación · " + s.review}
        </p>
        {juniors && isJunior(a.route) && (
          <Action href={"/juniors?ruta=" + a.route} variant="gold" icon="star">
            {juniors.title}
          </Action>
        )}
        {!user && !isJunior(a.route) && (
          <div className="flex flex-wrap items-center justify-between gap-5 border-t border-white/20 pt-5">
            <p>Guarda el resultado y continúa en cualquier dispositivo.</p>
            <Action href={"/registro?next=/resultados/" + id} variant="gold">
              Guardar mi progreso
            </Action>
          </div>
        )}
      </div>
      {access ? (
        <>
          {studio && user && source && (
            <ExamVocabulary attempt={a} user={user} papers={papers} copy={studio} />
          )}
          <div className="flex flex-wrap gap-3">
            {second && (
              <Begin data={{ mode: "lesson", topic: a.topic, stage: a.stage, previous: id }} gold>
                Continuar al segundo bloque
              </Begin>
            )}
            {focus && nextLevel && !(copy && Object.hasOwn(examLevels, a.route)) && (
              <Action
                variant="gold"
                href={
                  "/practicar/" + a.questions[0].slug + "?tipo=" + a.format + "&nivel=" + nextLevel
                }
              >
                Subir a {stages[nextLevel]}
              </Action>
            )}
            {focus ? (
              <Action
                href={
                  "/practicar/" + a.questions[0].slug + "?tipo=" + a.format + "&nivel=" + a.stage
                }
                variant="outline"
              >
                Cambiar ejercicio o nivel
              </Action>
            ) : a.mode === "paper" ? (
              <>
                {nextPaper && (
                  <Action href={"/simulacros/" + nextPaper.slug}>
                    {listings.mocks.nextPaper} · {exam.profile.parts[nextPaper.component][0]}
                  </Action>
                )}
                <Action
                  href={
                    exam
                      ? "/simulacros?ruta=" + exam.profile.id + "#" + exam.parts[0].id
                      : "/simulacros/" + (a.slug || a.source)
                  }
                  variant="outline"
                >
                  Volver al simulacro
                </Action>
              </>
            ) : a.topic ? (
              <Action href={"/gramatica/" + a.questions[0].slug + "#practica"} variant="outline">
                Volver a los niveles
              </Action>
            ) : (
              <Action href="/practicar" variant="outline">
                Seguir practicando
              </Action>
            )}
            {profile && (
              <Action href={"/certificados/" + profile.id} variant="outline">
                {profile.short}
              </Action>
            )}
            {user && (
              <Action href="/mi-cuenta/progreso" variant="outline">
                Ver progreso
              </Action>
            )}
          </div>
          <h2 className="h3">Resultados por área</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((g) => {
              const qs = a.questions.filter((q) => (q.group || q.slug) === g);
              const totals = marks(qs, a.answers);
              const first = qs.find((q) => !correction(q, a.answers[q.id]).correct) || qs[0];
              const lesson = lessonFor(first);
              const title = lesson?.title.en || g?.replaceAll("-", " ");
              const request = retry(first);
              return (
                <div className="panel grid gap-3 p-5" key={g}>
                  <h3 className="h5">{title}</h3>
                  <p>
                    {totals.total
                      ? totals.correct +
                        " de " +
                        totals.total +
                        " " +
                        (totals.total === 1 ? "pregunta" : "preguntas")
                      : "Autoevaluación guiada"}
                  </p>
                  {(first.slug || request) && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {first.slug && (
                        <Link
                          className="text-link"
                          href={"/gramatica/" + first.slug + "#" + first.block}
                        >
                          Repasar la regla
                          {lesson &&
                            !permitted(lesson, user) &&
                            (isJunior(lesson.routes[0]) ? " · Juniors" : " · Plus")}
                        </Link>
                      )}
                      {request && (
                        <Begin small data={request} label={"Practicar de nuevo · " + title}>
                          Practicar de nuevo{diagnostic && " · 3"}
                        </Begin>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <h2 id="correccion" className="h3 scroll-mt-24">
            Corrección pregunta a pregunta
          </h2>
          <nav aria-label="Filtrar correcciones" className="flex flex-wrap gap-2">
            {filters.map(([key, label, include]) => (
              <Link
                key={key}
                href={"/resultados/" + id + "?ver=" + key + "#correccion"}
                aria-current={filter[0] === key ? "page" : undefined}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold hover:border-secondary aria-[current]:border-secondary aria-[current]:bg-brand aria-[current]:text-white"
              >
                {label} · {a.questions.filter(include).length}
              </Link>
            ))}
          </nav>
          {!a.questions.some(filter[2]) && <p className="panel">No hay preguntas en este grupo.</p>}
          {a.questions.map((q, i) => {
            if (!filter[2](q)) return null;
            const c = correction(q, a.answers[q.id]);
            return (
              <article className="panel grid gap-4" key={q.id}>
                <Tag tone={c.correct === null ? "grey" : c.correct ? "green" : "red"}>
                  {i + 1} ·{" "}
                  {c.correct === null
                    ? "Autoevaluación"
                    : c.correct
                      ? "✓ Correcta"
                      : answered(q, a.answers[q.id])
                        ? "✕ Incorrecta"
                        : "En blanco"}
                </Tag>
                {q.image && (
                  <Image
                    src={q.image}
                    width={1086}
                    height={362}
                    alt={questionImageAlt(q)}
                    className="mx-auto h-auto max-h-[340px] w-auto max-w-full rounded-xl object-contain"
                  />
                )}
                {q.hasAudio && (
                  <Listening
                    attempt={id}
                    question={q.id}
                    labels={instructions}
                    studio={studio}
                    cue={q.cue}
                    transcript={q.transcript}
                  />
                )}
                {q.passage && (
                  <details>
                    <summary>Consultar texto</summary>
                    <p lang="en" className="whitespace-pre-line">
                      {q.passage}
                    </p>
                  </details>
                )}
                <h3 className="h5" lang={promptLang(q)}>
                  {q.prompt}
                </h3>
                {studio && c.weight && (
                  <b>
                    {c.points === 1 ? studio.partial : studio.points} · {c.points}/{c.weight}
                  </b>
                )}
                {studio && q.proof && (
                  <div className="rounded-xl bg-tint p-4">
                    <b>{studio.proof}</b>
                    <p lang="en">{q.proof}</p>
                  </div>
                )}
                {copy && a.drafts?.[q.id] && (
                  <div className="quest-note whitespace-pre-wrap wrap-anywhere">
                    <b>{copy.first}</b>
                    <p lang="en">{a.drafts[q.id]}</p>
                    <strong>{copy.revise}</strong>
                  </div>
                )}
                <Feedback review c={c} />
                {studio && c.correct === false && q.topicId && q.objective && retry(q, true) && (
                  <div className="justify-self-start">
                    <Begin small data={retry(q, true)}>
                      {studio.improve} · 3
                    </Begin>
                  </div>
                )}
                {c.checklist && (
                  <Checklist
                    attempt={id}
                    id={q.id}
                    criteria={c.checklist}
                    initial={a.selfReview?.[q.id]}
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {q.slug && (
                    <Link href={"/gramatica/" + q.slug + "#" + q.block} className="text-link">
                      Ver explicación
                      {lessonFor(q) &&
                        !permitted(lessonFor(q), user) &&
                        (isJunior(lessonFor(q).routes[0]) ? " · Juniors" : " · Plus")}
                    </Link>
                  )}
                  <Report
                    attempt={id}
                    id={q.id}
                    translation={
                      q.type === "translation" && !!a.answers[q.id]?.trim() && !c.correct
                    }
                  />
                </div>
              </article>
            );
          })}
        </>
      ) : (
        <p className="panel">
          Tu puntuación se conserva. Para revisar las preguntas de Plus, reactiva la suscripción.
        </p>
      )}
    </Section>
  );
}
