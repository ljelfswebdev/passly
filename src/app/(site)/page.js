import { pageMeta } from "@/lib/search";
import SearchData from "@/components/SearchData";
import Link from "@/components/SiteLink";
import { TeacherSection } from "@/components/classroom/TeacherPlan";
import { teacherAccount } from "@/lib/billing/access";
import HomeBanner from "@/components/HomeBanner";
import { Section, Action, Label, IconTile } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import { Comparison, Faq, Plans, FinalCTA } from "@/components/Marketing";
import HomeExample from "@/components/HomeExample";
import { formats } from "@/lib/learning/exercises";
import { publicCatalogue, session, studyHistory, siteUrl } from "@/lib/auth";

import { nextTask } from "@/lib/learning/plan";
export async function generateMetadata() {
  const { general, guest } = (await publicCatalogue()).settings;
  return pageMeta("/", general.title, general.description, {
    absolute: true,
    image: guest.cover?.url || "/cambridge.webp",
  });
}
export default async function Home() {
  const [{ user }, data, history] = await Promise.all([
    session(),
    publicCatalogue(),
    studyHistory(),
  ]);
  const { profiles, settings } = data;
  const next = nextTask(history, data.lessons, user, data.settings);
  const h = settings.homepage;
  const demos = settings.demos.slice(0, 3);
  const sample = demos[2];
  return (
    <>
      <SearchData
        items={[
          {
            "@type": "WebSite",
            name: "Passly",
            alternateName: [settings.general.descriptor].filter(Boolean),
            url: siteUrl() + "/",
            inLanguage: "es-ES",
            description: settings.general.description,
          },
        ]}
      />
      <HomeBanner
        banner={user ? settings.member : settings.guest}
        member={!!user}
        person={user?.name?.split(" ")[0]}
        next={next}
        resume={!user && history.some((a) => !a.submitted)}
      />
      {h.showExams && (
        <section id="examenes" className="exam-choice bg-surface">
          <div className="container">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2>{h.examTitle}</h2>
              <Link
                href={h.helpLink}
                className="inline-flex items-center gap-2 font-bold text-secondary hover:underline"
              >
                {h.helpButton}
                <Icon name="arrow" />
              </Link>
            </div>
            <Comparison profiles={profiles} />
            {settings.studio && (
              <Link
                href="/vocabulario"
                className="mt-6 flex flex-wrap items-center gap-3 rounded-panel border border-line bg-tint p-5 hover:border-secondary"
              >
                <Icon name="book" size={26} />
                <div className="min-w-0 flex-1">
                  <h3 className="h5">{settings.studio.title}</h3>
                  <p className="mt-1 text-sm text-muted">{settings.studio.intro}</p>
                </div>
                <Icon name="arrow" />
              </Link>
            )}
          </div>
        </section>
      )}
      {h.showFeatures && (
        <Section
          background="pale"
          spacing="small"
          label={h.resources}
          layout="grid gap-y-6 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line"
        >
          {h.features.map(({ icon, title, copy, link: href }) => (
            <Link
              href={href}
              key={icon}
              className="motion-card group flex items-center gap-3.5 sm:pr-3 lg:justify-center lg:px-3 lg:first:justify-start lg:first:pl-0 lg:last:justify-end lg:last:pr-0 xl:gap-4"
            >
              <IconTile large name={icon} />
              <div className="grid gap-1">
                <h2 className="h5 transition-colors group-hover:text-secondary">{title}</h2>
                <p className="text-[.88rem] leading-snug text-muted">{copy}</p>
              </div>
            </Link>
          ))}
        </Section>
      )}
      {h.showSteps && (
        <Section background="white" layout="grid items-center gap-10 md:grid-cols-2 lg:gap-24">
          <div className="grid gap-5">
            <Label>{h.stepsLabel}</Label>
            <h2>{h.stepsTitle}</h2>
            {h.steps.map(({ title: t, copy: c }, i) => (
              <div key={t} className="motion-card mt-2 flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint font-bold text-secondary">
                  {i + 1}
                </span>
                <div>
                  <h3 className="h5">{t}</h3>
                  <p className="mt-1 text-muted">{c}</p>
                </div>
              </div>
            ))}
          </div>
          <HomeExample
            demos={demos}
            instructions={Object.fromEntries(
              demos.map(({ type }) => [type, settings.instructions[type]]),
            )}
          >
            <div className="panel grid min-h-[28rem] content-center gap-5">
              <Label>{formats[sample.type]}</Label>
              <p className="h5">{sample.prompt}</p>
              <p>{settings.instructions[sample.type]}</p>
              <div className="flex flex-wrap gap-2" lang="en">
                {sample.tiles?.map((word, i) => (
                  <span className="rounded-lg border border-line p-3 font-semibold" key={i}>
                    {word}
                  </span>
                ))}
              </div>
              <Action href="/practicar">{settings.listings.practice.title}</Action>
            </div>
          </HomeExample>
        </Section>
      )}
      {settings.classroom && (
        <Section spacing="small">
          <TeacherSection data={data} user={user} />
        </Section>
      )}
      {h.showPlans && !teacherAccount(user) && (
        <Section layout="grid gap-9">
          <div className="grid justify-items-center gap-3 text-center">
            <Label>{h.plansLabel}</Label>
            <h2>{h.plansTitle}</h2>
          </div>
          <Plans data={data} user={user} compact />
        </Section>
      )}
      {h.showFaq && (
        <Section background="white">
          <Faq faq={settings.faq} copy={h} />
        </Section>
      )}
      {h.showEnd && <FinalCTA copy={h} />}
    </>
  );
}
