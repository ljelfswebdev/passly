import { notFound } from "next/navigation";
import { session, publicCatalogue } from "@/lib/auth";
import { permitted } from "@/lib/billing/access";
import { revision } from "@/lib/admin/catalogue";
import { pageMeta } from "@/lib/search";
import { Section, Head } from "@/components/ui/Shared";
import Vocabulary from "@/components/learning/Vocabulary";

export async function generateMetadata() {
  const {
    settings: { studio },
  } = await publicCatalogue();
  if (studio) return pageMeta("/vocabulario", studio.title, studio.intro);
  return {};
}

export default async function VocabularyPage({ searchParams }) {
  const [
    { user },
    {
      settings: { studio },
      papers,
      profiles,
    },
    query,
  ] = await Promise.all([session(), publicCatalogue(), searchParams]);
  if (!studio) notFound();
  const available = papers.filter((p) => p.training && permitted(p, user));
  const decks = await Promise.all(
    available
      .filter((p) => p.training === "vocabulary")
      .map(async (paper) => {
        const pack = await revision(paper.hash);
        const practice = available.filter(
          (p) => p.deck === paper.deck && p.routes[0] === paper.routes[0],
        );
        const audio = practice.find((p) => p.training === "dictation");
        return {
          id: paper.deck,
          title: paper.title.split(" · ").slice(1).join(" · ") || paper.title,
          level: profiles.find((p) => p.id === paper.routes[0])?.level,
          sets: practice.map((p) => ({ slug: p.slug, title: p.title.split(" · ")[0] })),
          cards: pack.questions.map((q, index) => ({
            ...q.card,
            id: q.id,
            source: paper.id,
            audio: audio ? "/api/vocabulary/" + audio.slug + "/" + index : null,
          })),
        };
      }),
  );
  const selected =
    decks.find((d) => d.id === query.tema) ||
    decks.find((d) => d.level === query.nivel) ||
    decks.find((d) => d.level === profiles.find((p) => p.id === user?.route)?.level) ||
    decks[0];
  return (
    <Section layout="mx-auto grid max-w-5xl gap-6">
      <Head title={studio.title} label={studio.cards}>
        {studio.intro}
      </Head>
      {selected && (
        <Vocabulary
          key={selected.id}
          decks={decks}
          initial={selected.id}
          copy={studio}
          member={Boolean(user)}
          saved={user?.words || []}
        />
      )}
    </Section>
  );
}
