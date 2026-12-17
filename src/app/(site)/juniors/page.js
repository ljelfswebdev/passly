import { JuniorLinks, JuniorIndex, GameShelf } from "@/components/juniors/Library";
import { notFound } from "next/navigation";
import { session, publicCatalogue, studyHistory } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";
import { pageMeta } from "@/lib/search";
import { isJunior, juniorRoutes, juniorLevels } from "@/lib/learning/juniors";
import { Section, Action } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import Link from "@/components/SiteLink";
import { Begin } from "@/components/learning/Controls";
import Voice from "@/components/juniors/Voice";
import Dinosaur from "@/components/juniors/Dinosaur";

export async function generateMetadata() {
  const { juniors } = (await publicCatalogue()).settings;
  if (!juniors) notFound();
  return pageMeta("/juniors", juniors.title, juniors.intro);
}

export default async function Juniors({ searchParams }) {
  const [{ profiles, papers, lessons, settings }, { user }, history, { ruta }] = await Promise.all([
    publicCatalogue(),
    session(),
    studyHistory(),
    searchParams,
  ]);
  const c = settings.juniors;
  const levels = profiles
    .filter((p) => isJunior(p.id))
    .sort((a, b) => juniorRoutes.indexOf(a.id) - juniorRoutes.indexOf(b.id));
  if (!c || !levels.length) notFound();
  const level = levels.find((p) => p.id === (ruta || user?.route)) || levels[0];
  const query = "?ruta=" + level.id;
  const belongs = (t) => t.routes.includes(level.id);
  const topics = lessons.filter(belongs);
  const tests = papers.filter(belongs);
  const activities = tests.filter((t) => !t.mock);
  const library = { level, lessons: topics, papers: tests, copy: c, user };
  const done = new Set(history.filter((a) => a.submitted).map((a) => a.source));
  const games = [
    ["paint", "🎨", c.paint],
    ["picture", "🎧", c.picture],
    ["hunt", "🔎", c.hunt],
    ["grammar", "🧩", c.practice],
    ["speaking", "🎤", c.spoken],
    ["cards", "🃏", settings.studio?.vocabulary],
  ];
  return (
    <Section spacing="small" layout="junior-world grid gap-6">
      <div className="junior-hero">
        <div className="grid justify-items-start gap-3">
          <span className="junior-badge">
            <Icon name="star" size={18} /> {juniorLevels[level.level]}
          </span>
          <h1>{c.title}</h1>
          <p>{c.intro}</p>
          <Voice text={c.guide} copy={c} />
        </div>
        <Dinosaur variant={juniorRoutes.indexOf(level.id)} />
      </div>
      <nav className="junior-levels" aria-label={c.choose}>
        {levels.map((p, i) => (
          <Link
            key={p.id}
            aria-current={level.id === p.id ? "page" : undefined}
            href={"/juniors?ruta=" + p.id}
            scroll={false}
          >
            <span>{i + 1}</span>
            {p.level}
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h3">{level.short}</h2>
        <Link className="text-link" href={"/certificados/" + level.id}>
          {settings.requirements.formatTitle} ↗
        </Link>
      </div>
      {c.grammar && (
        <>
          <JuniorLinks {...library} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h3">{c.games}</h2>
            <Link className="text-link" href={"/simulacros" + query + "#practica"}>
              {settings.listings.mocks.bankTitle} ({activities.length}) ↗
            </Link>
          </div>
        </>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {games.map(([kind, icon, label]) => {
          if (!label) return null;
          const grammar = kind === "grammar";
          const group = grammar
            ? topics
            : activities.filter((p) =>
                kind === "speaking"
                  ? p.component === 2
                  : kind === "cards"
                    ? p.training === "vocabulary"
                    : p.activity === kind && !p.training,
              );
          const available = group.filter((p) => permitted(p, user));
          const next = available.find((p) => !done.has(p.id)) || available[0];
          if (!next) return null;
          const draft = history.find((a) => !a.submitted && a.source === next.id);
          const count = available.filter((p) => done.has(p.id)).length;
          const action = grammar
            ? { mode: "lesson", topic: next.id, stage: "easy" }
            : { mode: "paper", slug: next.slug };
          return (
            <article key={kind} className="junior-game panel">
              <div className="flex items-center gap-4">
                <span className="junior-sticker" aria-hidden="true">
                  {icon}
                </span>
                <div className="grid gap-1">
                  <h3 className="h5">{label}</h3>
                  <p className="text-sm text-muted">{grammar ? next.title.es : next.title}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {c.unlocked && (
                  <span className="text-sm">
                    {c.unlocked} · {available.length}
                  </span>
                )}
                <progress value={count} max={group.length} aria-label={label} />
                <strong className="text-sm">
                  {count}/{group.length}
                </strong>
              </div>
              {draft ? (
                <Action href={"/intentos/" + draft._id}>{settings.guest.resume}</Action>
              ) : (
                <Begin data={action}>{c.play}</Begin>
              )}
              {c.showAll && <GameShelf items={group} copy={c} user={user} />}
            </article>
          );
        })}
      </div>
      {c.grammar && <JuniorIndex {...library} />}
      <nav className="flex flex-wrap gap-3">
        <Action href={"/gramatica" + query} icon="book">
          {settings.listings.grammar.label}
        </Action>
        <Action href={"/simulacros" + query} icon="paper" variant="gold">
          {settings.homepage.features?.[2]?.title || settings.listings.mocks.title}
        </Action>
        <Action href={"/simulacros" + query + "#practica"} variant="outline">
          {settings.listings.mocks.bankTitle}
        </Action>
        <Action href="/clase" icon="cap" variant="outline">
          {settings.classroom.studentCta}
        </Action>
      </nav>
      <p className="max-w-prose text-sm text-muted">{c.family}</p>
    </Section>
  );
}
