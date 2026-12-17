import Dinosaur from "@/components/juniors/Dinosaur";
import { isJunior, juniorRoutes } from "@/lib/learning/juniors";
import { publicPosts } from "@/lib/blog/posts";
import { requestTime } from "@/lib/clock";
import { pageMeta, breadcrumbs, absolute } from "@/lib/search";
import SearchData from "@/components/SearchData";
import MockExams from "@/components/learning/MockExams";
import Image from "next/image";
import { notFound } from "next/navigation";
import StudyLink from "@/components/learning/StudyLink";
import Link from "@/components/SiteLink";
import { Section, Action } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import { publicCatalogue, session, studyHistory } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";

async function profile(params) {
  const { slug } = await params;
  const p = (await publicCatalogue()).profiles.find((p) => p.id === slug);
  if (!p) notFound();
  return p;
}
export async function generateMetadata({ params }) {
  const p = await profile(params);
  const text = (await publicCatalogue()).settings.general.search?.[p.level?.toLowerCase()] || p;
  return pageMeta("/certificados/" + p.id, text.title, text.description, {
    image: p.level && !isJunior(p.id) ? "/" + p.level.toLowerCase() + ".webp" : undefined,
  });
}

export default async function Page({ params }) {
  const [p, { settings, profiles, lessons, papers }, { user }, history] = await Promise.all([
    profile(params),
    publicCatalogue(),
    session(),
    studyHistory(),
  ]);
  const c = settings.requirements;
  const search = settings.general.search;
  const level = p.level?.toLowerCase();
  const text = search?.[level] || p;
  const articles = search
    ? (await publicPosts(requestTime())).filter((post) => post.exam === level).slice(0, 4)
    : [];
  const path = "/certificados/" + p.id;
  const mocks = settings.listings.mocks;
  const query = "?ruta=" + p.id;
  const topics = lessons.filter((t) => t.routes.includes(p.id));
  const tests = papers.filter((t) => t.routes.includes(p.id));
  const completed = new Set(history.filter((a) => a.submitted).map((a) => a.source));
  return (
    <Section spacing="small">
      <SearchData
        items={[
          breadcrumbs([c.title, "/requisitos"], [text.title, path]),
          {
            "@type": "LearningResource",
            name: text.title,
            description: text.description,
            educationalLevel: p.level,
            url: absolute(path),
            inLanguage: "es-ES",
            teaches: p.title,
          },
        ]}
      />
      <nav className="exam-tabs" aria-label={c.compare}>
        {profiles.map((r) => (
          <Link
            key={r.id}
            data-level={r.level}
            href={"/certificados/" + r.id}
            aria-current={p.id === r.id ? "page" : undefined}
          >
            {r.short}
          </Link>
        ))}
      </nav>
      <div className="exam-head" data-level={p.level}>
        <div>
          <strong>{c.certificateLabel}</strong>
          <h1>{text.title}</h1>
          <p className="max-w-prose text-lg">{text.description}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {isJunior(p.id) && settings.juniors && (
              <Action href={"/juniors" + query} variant="gold" icon="star">
                {settings.juniors.play}
              </Action>
            )}
            <Action href="#simulacros" icon="paper">
              {settings.homepage.features?.[2]?.title || mocks.title}
            </Action>
            <Action href="#practica" variant="outline" icon="pencil">
              {mocks.bankTitle || c.formatTitle}
            </Action>
            <Action href={"/gramatica" + query} variant="outline" icon="book">
              {settings.homepage.features?.[0]?.title || settings.listings.grammar.label}
            </Action>
          </div>
        </div>
        {isJunior(p.id) ? (
          <Dinosaur variant={juniorRoutes.indexOf(p.id)} />
        ) : (
          p.level && (
            <Image alt="" width={230} height={230} src={"/" + p.level.toLowerCase() + ".webp"} />
          )
        )}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.35fr]">
        <aside id="guia" className="grid gap-5">
          <h2 className="h3">{c.year}</h2>
          <div className="panel grid gap-4">
            <p className="whitespace-pre-line">{p.condition}</p>
            <p className="text-sm text-muted">{c.notice}</p>
            <a className="text-link" href={p.url}>
              {c.formatLinkText}
            </a>
            {p.samples && (
              <a className="text-link" href={p.samples}>
                {c.samplesLabel}
              </a>
            )}
            <a className="text-link" href={c.source}>
              {c.shortSource}
            </a>
          </div>
        </aside>
        <div id="simulacros" className="grid min-w-0 gap-5">
          <h2 className="h3">{mocks.title}</h2>
          <MockExams
            comingSoon={settings.pricing.comingSoon}
            profiles={[p]}
            papers={tests}
            history={history}
            user={user}
            copy={settings.listings.mocks}
          />
        </div>
      </div>
      <h2 className="h3" id="practica">
        {mocks.bankTitle || c.formatTitle}
      </h2>
      <nav className="level-shortcuts" data-level={p.level} aria-label={c.formatTitle}>
        {p.parts.map(([name], i) => (
          <a key={name} href={"#part-" + i}>
            {name}
          </a>
        ))}
        <a href="#guia">{c.year}</a>
        <a href="#simulacros">{mocks.title}</a>
      </nav>
      <div className="grid items-start gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div className="grid gap-5">
          {p.parts.map(([name, time, detail], i) => (
            <article id={"part-" + i} className="panel" key={name} data-level={p.level}>
              <div className="mb-3 flex items-center gap-3">
                <span className="exam-go">
                  <Icon
                    name={
                      ["book", "pencil", "headphones", "mic"][
                        i + (p.parts.length === 3 && i > 0 ? 1 : 0)
                      ] || "paper"
                    }
                  />
                </span>
                <h3 className="h4">{name}</h3>
                <strong className="ml-auto shrink-0 text-sm">{time}</strong>
              </div>
              <p className="text-sm font-bold text-secondary">{detail}</p>
              {p.tips?.[i] && <p className="mt-3 mb-4 text-muted">{p.tips[i]}</p>}
              <details className="skill-practice">
                <summary className="font-bold text-secondary">
                  {mocks.bankTitle || c.formatTitle} ·{" "}
                  {tests.filter((t) => t.component === i && !t.mock).length}
                </summary>
                {tests
                  .filter((t) => t.component === i && !t.mock)
                  .sort((a, b) => Number(!permitted(a, user)) - Number(!permitted(b, user)))
                  .map((t) => (
                    <StudyLink
                      compact
                      comingSoon={!permitted(t, user) && settings.pricing.comingSoon}
                      key={t.id}
                      className="exam-link"
                      href={
                        "/simulacros/" + t.slug + "?volver=" + encodeURIComponent(query.slice(1))
                      }
                    >
                      <span>
                        {t.title}
                        <small>
                          {t.minutes} min ·{" "}
                          {t.access === "plus"
                            ? isJunior(p.id)
                              ? "Juniors"
                              : "Plus"
                            : settings.pricing.freeTitle}
                        </small>
                      </span>
                      <Icon
                        name={
                          !permitted(t, user) ? "lock" : completed.has(t.id) ? "circle" : "arrow"
                        }
                      />
                    </StudyLink>
                  ))}
              </details>
            </article>
          ))}
          <Action href={"/simulacros" + query + "#practica"}>
            {mocks.bankTitle || mocks.title} ({tests.length})
          </Action>
        </div>
        <aside className="grid gap-5">
          {articles.length > 0 && (
            <div className="panel">
              <h2 className="h4 mb-4">
                {search.relatedGuides} · {p.short}
              </h2>
              {articles.map((post) => (
                <Link key={post._id} className="exam-link" href={"/blog/" + post._id}>
                  <span>{post.title}</span>
                  <Icon name="chevron" />
                </Link>
              ))}
            </div>
          )}
          <Action href={"/practicar" + query} icon="pencil">
            {settings.homepage.features?.[1]?.title || settings.listings.practice.label}
          </Action>
          <div className="panel">
            <h2 className="h4 mb-4">{settings.listings.grammar.title}</h2>
            {topics.slice(0, 6).map((t) => (
              <StudyLink
                compact
                comingSoon={!permitted(t, user) && settings.pricing.comingSoon}
                key={t.id}
                href={"/gramatica/" + t.slug}
                className="exam-link"
              >
                <span>
                  {t.title.en}
                  <small>{t.title.es}</small>
                </span>
                <Icon name={permitted(t, user) ? "chevron" : "lock"} />
              </StudyLink>
            ))}
            <Action href={"/gramatica" + query} variant="outline">
              {settings.homepage.features?.[0]?.title || settings.listings.grammar.label} (
              {topics.length})
            </Action>
          </div>
        </aside>
      </div>
    </Section>
  );
}
