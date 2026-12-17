import { pageMeta, snippet, breadcrumbs } from "@/lib/search";
import SearchData from "@/components/SearchData";
import { notFound } from "next/navigation";
import { Section, Head, Back, Action, Tag } from "@/components/ui/Shared";
import { PaperStart } from "@/components/learning/Controls";
import { Locked } from "@/components/learning/Catalogue";
import { permitted } from "@/lib/billing/access";
import { revision } from "@/lib/admin/catalogue";
import { routeName, score } from "@/lib/learning/constants";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { papers, profiles } = await publicCatalogue();
  const paper = papers.find((p) => p.slug === slug);
  if (!paper) notFound();
  const title = routeName(paper.routes[0], profiles) + " · " + paper.title;
  return pageMeta("/simulacros/" + slug, title, snippet(title, paper.description), {
    index: paper.access === "free",
  });
}
export default async function Page({ params, searchParams }) {
  const [{ papers, profiles, settings }, { slug }, { volver }, history, { user }] =
    await Promise.all([publicCatalogue(), params, searchParams, studyHistory(), session()]);
  const p = papers.find((p) => p.slug === slug);
  if (!p) notFound();
  const current = history.filter((a) => a.source === p.id);
  const pending = current.find((a) => !a.submitted),
    rows = current.filter((a) => a.submitted);
  const allowed = permitted(p, user);
  const pack = allowed ? await revision(p.hash) : null;
  return (
    <Section>
      {p.access === "free" && (
        <SearchData
          items={[
            breadcrumbs(
              [settings.listings.mocks.title, "/simulacros"],
              [routeName(p.routes[0], profiles), "/certificados/" + p.routes[0]],
              [p.title, "/simulacros/" + slug],
            ),
          ]}
        />
      )}
      <div className="flex flex-wrap justify-between">
        {p.hasAudio && !volver ? (
          <Back href="/listening">{settings.listings.listening.title}</Back>
        ) : (
          <Back
            href={"/simulacros" + (volver ? "?" + new URLSearchParams(volver) + "#practica" : "")}
          >
            Simulacros
          </Back>
        )}
        <Action size="small" variant="outline" href={"/certificados/" + p.routes[0]}>
          {routeName(p.routes[0], profiles)}
        </Action>
      </div>
      <Head title={p.title} label={routeName(p.routes[0], profiles)}>
        {p.description}
      </Head>
      {allowed && pending && (
        <Action href={"/intentos/" + pending._id}>Continuar intento guardado</Action>
      )}
      {!pack ? (
        <Locked route={p.routes[0]} title={p.title} pricing={settings.pricing} />
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[1.3fr_1fr]">
          <div className="panel grid gap-5">
            <Tag>
              {p.mock || "Práctica parcial"} · {p.count} tareas
            </Tag>
            <h2 className="h4">Estructura</h2>
            {[...new Set(pack.questions.map((q) => q.group))].map((g) => (
              <p className="flex justify-between gap-3 border-b border-line pb-3" key={g}>
                {g}
                <strong>{pack.questions.filter((q) => q.group === g).length}</strong>
              </p>
            ))}
            <p className="text-muted">
              {p.hasAudio
                ? settings.listings.listening.intro
                : p.mock
                  ? settings.listings.mocks.intro
                  : settings.guide.rules[0] + " " + settings.guide.notice}
            </p>
          </div>
          <div className="panel grid gap-5">
            <h2 className="h4">Antes de empezar</h2>
            {rows.length > 0 && (
              <p>
                Intentos · {rows.length}
                <br />
                Último · {score(rows[0].score)}
                <br />
                Mejor ·{" "}
                {score([...rows].sort((a, b) => b.score.correct - a.score.correct)[0].score)}
              </p>
            )}
            <PaperStart
              timedByDefault={!!p.mock}
              slug={slug}
              minutes={p.minutes}
              audioClock={
                pack.questions.every((q) => q.audio || q.audioFrom)
                  ? settings.instructions.audioClock
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </Section>
  );
}
