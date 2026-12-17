import LessonGames from "@/components/juniors/LessonGames";
import { isJunior } from "@/lib/learning/juniors";
import { pageMeta, snippet, breadcrumbs } from "@/lib/search";
import SearchData from "@/components/SearchData";
import { notFound } from "next/navigation";
import { Section, Back, Action, Tag } from "@/components/ui/Shared";
import { Locked } from "@/components/learning/Catalogue";
import Lesson from "@/components/learning/Lesson";
import { Begin, SaveTopic } from "@/components/learning/Controls";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
import { revision } from "@/lib/admin/catalogue";
import { permitted } from "@/lib/billing/access";
import { stages, score } from "@/lib/learning/constants";
import { stageResult } from "@/lib/learning/progress";
async function topic(params) {
  const { slug } = await params;
  const t = (await publicCatalogue()).lessons.find((l) => l.slug === slug);
  if (!t) notFound();
  return t;
}
export async function generateMetadata({ params }) {
  const { settings, profiles } = await publicCatalogue();
  const t = await topic(params);
  const level = profiles.find((p) => p.id === t.routes[0])?.level || t.level;
  const prefix = settings.general.search?.lessonLabel || settings.listings.grammar.label;
  const label = [prefix, level].filter(Boolean).join(" ");
  const title = label + " · " + t.title.es;
  const description = snippet(
    t.title.en + " · " + label,
    t.access === "free" ? (await revision(t.hash)).topic.summary : t.title.es,
  );
  return pageMeta("/gramatica/" + t.slug, title, description, { index: t.access === "free" });
}
export default async function Page({ params, searchParams }) {
  const [t, { user }, history, { volver }] = await Promise.all([
    topic(params),
    session(),
    studyHistory(),
    searchParams,
  ]);
  const { settings } = await publicCatalogue();
  const allowed = permitted(t, user);
  const pack = allowed ? await revision(t.hash) : null;
  return (
    <>
      <Section spacing="small">
        {t.access === "free" && (
          <SearchData
            items={[
              breadcrumbs(
                [settings.listings.grammar.title, "/gramatica"],
                [t.title.es, "/gramatica/" + t.slug],
              ),
            ]}
          />
        )}
        <Back href={"/gramatica" + (volver ? "?" + new URLSearchParams(volver) : "")}>Temario</Back>
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <Tag>
                {t.module} · {t.level}
              </Tag>
              {t.access === "plus" && (
                <Tag tone="gold">{isJunior(t.routes[0]) ? "Juniors" : "Plus"}</Tag>
              )}
            </div>
            <h1 lang="en">{t.title.en}</h1>
            <p className="body-large text-muted">
              {t.title.es} · {t.minutes} min de lectura · {t.count} preguntas
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {allowed && (
              <Action href={"/practicar/" + t.slug} size="small">
                Elegir ejercicio
              </Action>
            )}
            {user ? (
              <SaveTopic id={t.id} initial={user.bookmarks.includes(t.id)} />
            ) : (
              <Action
                size="small"
                variant="outline"
                href={"/login?next=/gramatica/" + t.slug}
                icon="bookmark"
              >
                Guardar
              </Action>
            )}
          </div>
        </div>
        {allowed && <LessonGames pack={pack} copy={settings.juniors} />}
        {allowed ? (
          <Lesson
            practiceHref={"/practicar/" + t.slug}
            blocks={pack.topic.blocks}
            initial={user?.preference}
          />
        ) : (
          <Locked
            route={t.routes[0]}
            title={t.title.en}
            pricing={(await publicCatalogue()).settings.pricing}
          >
            <Action href={"/practicar/" + t.slug} variant="outline">
              Probar una muestra gratuita
            </Action>
          </Locked>
        )}
      </Section>
      {allowed && (
        <Section id="practica" background="white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2>Practica este tema</h2>
            <Action href={"/practicar/" + t.slug} variant="gold">
              Elegir ejercicio y dificultad
            </Action>
          </div>
          <h3 className="h4">Recorrido completo por niveles</h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(stages).map(([stage, label], i) => {
              const result = stageResult(history, t.id, stage);
              const attempts = history.filter(
                (a) =>
                  a.mode === "lesson" &&
                  a.topic === t.id &&
                  a.stage === stage &&
                  a.revision === t.hash,
              );
              const draft = attempts.find((a) => !a.submitted);
              const first =
                stage !== "selfTest" &&
                attempts.find(
                  (a) =>
                    a.part === 0 &&
                    a.score?.total === 5 &&
                    a.submitted &&
                    !attempts.some((b) => b.run === a.run && b.part === 1),
                );
              return (
                <div key={stage} className="panel flex flex-col gap-4 p-5">
                  <Tag tone={result.done ? "green" : "grey"}>
                    {result.done ? "Completado" : "Nivel " + (i + 1)}
                  </Tag>
                  <h3 className="h4">{label}</h3>
                  <p className="body-small text-muted">
                    {i === 3 ? "10 preguntas sin pistas" : "10 preguntas"} · {i + 4} min aprox.
                  </p>
                  {result.done && (
                    <p className="text-sm">
                      Último {score(result.latest)}
                      <br />
                      Mejor {score(result.best)}
                    </p>
                  )}
                  <div className="mt-auto">
                    {draft ? (
                      <Action href={"/intentos/" + draft._id}>Continuar</Action>
                    ) : (
                      <Begin
                        data={{
                          mode: "lesson",
                          topic: t.id,
                          stage,
                          previous: first ? first._id : undefined,
                        }}
                        gold={i === 0}
                      >
                        {first ? "Segundo bloque" : result.done ? "Repetir" : "Empezar"}
                      </Begin>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}
    </>
  );
}
