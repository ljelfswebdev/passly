import { pageMeta } from "@/lib/search";
import { notFound } from "next/navigation";
import StudyLink from "@/components/learning/StudyLink";
import Link from "@/components/SiteLink";
import Icon from "@/components/ui/Icon";
import { Section, Head } from "@/components/ui/Shared";
import { session, publicCatalogue, studyHistory } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";
import { score } from "@/lib/learning/constants";

const previewSize = 4;

export async function generateMetadata() {
  const { listening } = (await publicCatalogue()).settings.listings;
  if (!listening) notFound();
  return pageMeta("/listening", listening.title, listening.intro);
}

export default async function ListeningPage({ searchParams }) {
  const [{ profiles, papers, settings }, history, { user }, { ruta }] = await Promise.all([
    publicCatalogue(),
    studyHistory(),
    session(),
    searchParams,
  ]);
  const selected = profiles.find((profile) => profile.id === ruta);
  const copy = settings.listings.listening;
  if (!copy) notFound();
  const levels = (selected ? [selected] : profiles)
    .map((profile) => ({
      profile,
      tests: papers
        .filter((paper) => paper.hasAudio && paper.routes.includes(profile.id))
        .sort((a, b) => Number(!!b.mock) - Number(!!a.mock)),
    }))
    .filter(({ tests }) => tests.length);

  function activity(test) {
    const previous = history.find((attempt) => attempt.source === test.id);
    const open = permitted(test, user);
    const resume = open && previous && !previous.submitted;
    return (
      <StudyLink
        compact
        comingSoon={!open && settings.pricing.comingSoon}
        className="exam-link"
        key={test.id}
        href={resume ? "/intentos/" + previous._id : "/simulacros/" + test.slug}
      >
        <span>
          {test.title}
          <small>
            {test.minutes} min · {test.count} {copy.tracks}{" "}
            {previous?.submitted
              ? " · " + score(previous.score)
              : resume
                ? " · " + settings.guest.resume
                : ""}
          </small>
        </span>
        <span className="exam-go">
          <Icon name={open ? "play" : "lock"} size={17} />
        </span>
      </StudyLink>
    );
  }

  return (
    <Section spacing="small">
      <Head title={selected ? selected.short + " · " + copy.title : copy.title} label={copy.label}>
        {copy.intro}
      </Head>
      {levels.length > 1 && (
        <nav className="level-shortcuts listening-levels" aria-label={copy.title}>
          {levels.map(({ profile }) => (
            <a
              key={profile.id}
              href={"#" + profile.id}
              data-level={profile.level}
              aria-label={profile.short}
            >
              <span className="hidden sm:inline">{profile.short}</span>
              <span className="sm:hidden">{profile.level}</span>
            </a>
          ))}
        </nav>
      )}
      <div className={selected ? "grid gap-5" : "grid items-start gap-5 md:grid-cols-2"}>
        {levels.map(({ profile, tests }) => {
          const remaining = tests.length - previewSize;
          return (
            <article
              className="panel listening-card overflow-hidden p-0"
              key={profile.id}
              id={profile.id}
              data-level={profile.level}
            >
              <Link className="listening-heading" href={"/certificados/" + profile.id}>
                <Icon name="headphones" size={24} />
                <h2 className="h4 grow">{profile.short}</h2>
                <Icon name="arrow" />
              </Link>
              <div className="px-4 sm:px-6">
                {tests.slice(0, previewSize).map(activity)}
                {remaining > 0 && (
                  <details className="listening-more">
                    <summary>
                      <span className="listening-expand">
                        {copy.showMore ?? settings.classroom?.more ?? settings.menus?.allLabel} (
                        {remaining})
                      </span>
                      <span className="listening-collapse">{copy.showLess ?? "−"}</span>
                      <span className="sr-only">{profile.short}</span>
                      <Icon name="down" size={17} />
                    </summary>
                    {tests.slice(previewSize).map(activity)}
                  </details>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
