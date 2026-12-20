import ChallengeCard from "@/components/learning/ChallengeCard";
import { listingMeta } from "@/lib/search";
import Link from "@/components/SiteLink";
import { Section, Head, Action } from "@/components/ui/Shared";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
import { membership, permitted } from "@/lib/billing/access";
import { resumeAttempt } from "@/lib/learning/plan";
import { formats } from "@/lib/learning/exercises";
import { TopicPicker } from "@/components/learning/Practice";
export async function generateMetadata({ searchParams }) {
  const data = await publicCatalogue();
  return listingMeta("/practicar", data.settings.listings.practice, await searchParams, 1);
}
export default async function Page({ searchParams }) {
  const [
    { user },
    history,
    {
      lessons,
      profiles,
      settings: {
        pricing,
        classroom,
        listings: { practice: copy },
      },
    },
    { tipo, q, plan, ruta },
  ] = await Promise.all([session(), studyHistory(), publicCatalogue(), searchParams]);
  const active = profiles.find((p) => p.id === ruta);
  const draft = resumeAttempt(
    history.filter((a) => a.mode !== "paper" && (!active || a.route === active.id)),
    user,
  );
  const chosen = Object.hasOwn(formats, tipo) ? tipo : "";
  const byTopic = Map.groupBy(
    history.filter((a) => a.mode === "focus" && a.submitted),
    (a) => a.topic,
  );
  const topics = lessons
    .filter((t) => !active || t.routes.includes(active.id))
    .map((t) => {
      const rows = byTopic.get(t.id) || [];
      return {
        id: t.id,
        title: t.title,
        slug: t.slug,
        locked: !permitted(t, user),
        level: t.level,
        access: t.access,
        done: new Set(rows.map((a) => a.format)).size,
        formats: t.formats?.filter((k) => Object.hasOwn(formats, k)).length,
      };
    })
    .sort((a, b) => Number(a.locked) - Number(b.locked));
  return (
    <Section spacing="small" layout="practice-in grid grid-cols-1 gap-6">
      <Head
        label={copy.label}
        title={copy.title}
        aside={
          <Link className="text-link py-2" href="/como-practicar">
            Cómo practicar
          </Link>
        }
      >
        {chosen ? "Elige un tema para practicar «" + formats[chosen] + "»." : copy.intro}
      </Head>
      <nav aria-label={copy.label} className="exam-tabs">
        <Link href="/practicar" aria-current={!active ? "page" : undefined}>
          Todos
        </Link>
        {profiles.map((profile) => (
          <Link
            href={"/practicar?ruta=" + profile.id}
            key={profile.id}
            data-level={profile.level}
            aria-current={profile.id === active?.id ? "page" : undefined}
          >
            {profile.short}
          </Link>
        ))}
      </nav>
      <ChallengeCard history={history} user={user} route={active?.id || user?.route} />
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-navy px-5 py-4 text-white">
          <div>
            <p className="text-xs font-bold tracking-wider text-tertiary uppercase">
              Sesión pendiente
            </p>
            <h2 className="h5 mt-1">{draft.title}</h2>
          </div>
          <Action href={"/intentos/" + draft._id} size="small" variant="gold">
            Continuar
          </Action>
        </div>
      )}
      <TopicPicker
        more={classroom?.more}
        comingSoon={pricing.comingSoon}
        key={active?.id || "all"}
        route={active?.id}
        topics={topics}
        initial={chosen}
        plan={membership(user)}
        initialQuery={typeof q === "string" ? q : ""}
        initialOnly={plan === "1"}
      />
    </Section>
  );
}
