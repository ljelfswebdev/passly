import { siteDocument } from "@/lib/admin/site";
import { journey, worldNumber } from "@/lib/learning/adventures";
import { playCopy } from "@/lib/learning/junior-copy";
import { Landscape, StartStop, Trail, Souvenirs, FamilyPanel } from "@/components/juniors/Trail";
import { isTeacher } from "@/lib/billing/access";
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
import WeeklyCase from "@/components/juniors/WeeklyCase";
import { Illustration } from "@/components/juniors/TrailScene";

export async function generateMetadata() {
  const { juniors } = (await publicCatalogue()).settings;
  if (!juniors) notFound();
  return pageMeta("/juniors", juniors.title, juniors.intro);
}

export default async function Juniors({ searchParams }) {
  const [{ profiles, papers, lessons, settings }, { user }, past, { ruta }, site] =
    await Promise.all([publicCatalogue(), session(), studyHistory(), searchParams, siteDocument()]);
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
  const history = past.filter((a) => a.route === level.id && permitted(a, user) && !a.team);
  const copy = playCopy(site);
  const chapters = site.adventures?.levels?.[level.id] || [];
  const { stops, next: mission, draft: resume } = journey(history, level.id, chapters);
  const done = new Set(
    history
      .filter((a) => a.submitted && (!a.casual || a.completed) && !a.timed)
      .map((a) => a.source),
  );
  const games = [
    ["paint", "🎨", c.paint],
    ["picture", "🎧", c.picture],
    ["hunt", "🔎", c.hunt],
    ["grammar", "🧩", c.practice],
    ["speaking", "🎤", c.spoken],
    ["cards", "🃏", settings.studio?.vocabulary],
  ];
  const lead = ["paint", "picture", "hunt"][worldNumber(level.id)];
  games.sort(([a], [b]) => Number(b === lead) - Number(a === lead));
  const first = activities.find((p) => p.activity === lead && permitted(p, user));
  const intro = chapters[mission?.stop]?.opening || c.intro;
  const featured = resume ? resume.story : mission;
  return (
    <Section spacing="small" layout="junior-world grid gap-6">
      <Landscape
        route={level.id}
        className={"dino-welcome" + (featured?.scene ? " dino-featured" : "")}
      >
        <div className="dino-intro">
          <span className="junior-badge">
            <Icon name="star" size={18} /> {juniorLevels[level.level]} · {c.title}
          </span>
          <h1>{resume?.title || mission?.title || c.title}</h1>
          <p>{resume?.story?.opening || (resume ? c.intro : intro)}</p>
          <div className="flex flex-wrap items-center gap-3">
            {resume ? (
              <Action href={"/intentos/" + resume._id} variant="gold">
                {copy.continue}
              </Action>
            ) : mission ? (
              <StartStop route={level.id} stop={mission} copy={copy} />
            ) : (
              first && (
                <Begin gold data={{ mode: "paper", slug: first.slug }}>
                  {c.play} · {c[lead]}
                </Begin>
              )
            )}
            <Voice text={resume?.story?.opening || (mission ? intro : c.guide)} copy={c} />
          </div>
        </div>
        {featured?.scene ? (
          <Illustration art={featured} />
        ) : (
          <Dinosaur variant={worldNumber(level.id)} />
        )}
      </Landscape>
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
      <WeeklyCase
        pack={site.adventures}
        route={level.id}
        zone={user?.zone}
        history={history}
        juniors={c}
      />
      {mission && <Trail route={level.id} stops={stops} copy={copy} teacher={isTeacher(user)} />}
      <Souvenirs history={history} route={level.id} stops={stops} copy={copy} juniors={c} />
      <div className="flex flex-wrap items-center justify-between gap-3" id="juegos">
        <h2 className="h3">{c.games || level.short}</h2>
        <Link className="text-link" href={"#biblioteca"}>
          {c.exams || settings.requirements.formatTitle} ↗
        </Link>
      </div>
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
          const next =
            available.find((p) =>
              history.some((a) => !a.submitted && a.casual && a.source === p.id),
            ) ||
            available.find((p) => !done.has(p.id)) ||
            available[0];
          if (!next) return null;
          const draft = history.find((a) => !a.submitted && a.casual && a.source === next.id);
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
                {c.unlocked && <span className="text-sm">{copy.played || c.unlocked}</span>}
                <progress value={count} max={available.length} aria-label={label} />
                <strong className="text-sm">
                  {count}/{available.length}
                </strong>
              </div>
              {draft ? (
                <Action href={"/intentos/" + draft._id}>{settings.guest.resume}</Action>
              ) : (
                <Begin label={c.play + " · " + label} data={action}>
                  {c.play}
                </Begin>
              )}
              {c.showAll && <GameShelf items={group} copy={c} user={user} />}
            </article>
          );
        })}
      </div>
      {mission && (
        <FamilyPanel
          history={history}
          route={level.id}
          stops={stops}
          copy={copy}
          studio={settings.studio}
          juniors={c}
          games={games}
          weekly={site.adventures?.weekly?.labels}
        />
      )}
      <div id="biblioteca" className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h3">{level.short}</h2>
        <Link className="text-link" href={"/certificados/" + level.id}>
          {settings.requirements.formatTitle} ↗
        </Link>
      </div>
      {c.grammar && <JuniorLinks {...library} />}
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
      {!mission && <p className="max-w-prose text-sm text-muted">{c.family}</p>}
    </Section>
  );
}
