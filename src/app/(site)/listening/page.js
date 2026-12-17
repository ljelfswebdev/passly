import { pageMeta } from "@/lib/search";
import { notFound } from "next/navigation";
import StudyLink from "@/components/learning/StudyLink";
import Link from "@/components/SiteLink";
import Icon from "@/components/ui/Icon";
import { Section, Head } from "@/components/ui/Shared";
import { session, publicCatalogue, studyHistory } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";
import { score } from "@/lib/learning/constants";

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
  return (
    <Section spacing="small">
      <Head title={selected ? selected.short + " · " + copy.title : copy.title} label={copy.label}>
        {copy.intro}
      </Head>
      <div className={selected ? "grid gap-5" : "grid gap-5 md:grid-cols-2"}>
        {(selected ? [selected] : profiles).map((profile) => {
          const tests = papers
            .filter((t) => t.hasAudio && t.routes.includes(profile.id))
            .sort((a, b) => Number(!!b.mock) - Number(!!a.mock));
          if (!tests.length) return null;
          return (
            <article
              className="panel overflow-hidden p-0"
              key={profile.id}
              data-level={profile.level}
            >
              <Link className="listening-heading" href={"/certificados/" + profile.id}>
                <Icon name="headphones" size={26} />
                <h2 className="h4 grow">{profile.short}</h2>
                <Icon name="arrow" />
              </Link>
              <div className="px-6 py-2">
                {tests.map((t) => {
                  const previous = history.find((a) => a.source === t.id);
                  const open = permitted(t, user);
                  const resume = open && previous && !previous.submitted;
                  return (
                    <StudyLink
                      compact
                      comingSoon={!permitted(t, user) && settings.pricing.comingSoon}
                      className="exam-link"
                      key={t.id}
                      href={resume ? "/intentos/" + previous._id : "/simulacros/" + t.slug}
                    >
                      <span>
                        {t.title}
                        <small>
                          {t.minutes} min · {t.count} {copy.tracks}{" "}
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
                })}
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
