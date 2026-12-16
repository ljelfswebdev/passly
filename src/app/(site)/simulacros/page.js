import { listingMeta } from "@/lib/search";
import MockExams from "@/components/learning/MockExams";
import { Section, Head, Action } from "@/components/ui/Shared";
import { Catalog } from "@/components/learning/Catalogue";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
export async function generateMetadata({ searchParams }) {
  const data = await publicCatalogue();
  return listingMeta(
    "/simulacros",
    data.settings.listings.mocks,
    await searchParams,
    Math.ceil(data.papers.length / 24),
  );
}
export default async function Page({ searchParams }) {
  const [data, history, { user }, params] = await Promise.all([
    publicCatalogue(),
    studyHistory(),
    session(),
    searchParams,
  ]);
  const copy = data.settings.listings.mocks;
  return (
    <Section>
      <Head
        label={copy.label}
        title={copy.title}
        aside={
          <Action href="/requisitos" variant="outline">
            Comparar exámenes
          </Action>
        }
      >
        {copy.intro}
      </Head>
      <MockExams
        comingSoon={data.settings.pricing.comingSoon}
        profiles={data.profiles.filter((p) => !params.ruta || p.id === params.ruta)}
        papers={data.papers}
        history={history}
        user={user}
        copy={copy}
      />
      {copy.bankTitle && (
        <h2 id="practica" className="h3">
          {copy.bankTitle}
        </h2>
      )}
      <Catalog data={data} params={params} user={user} history={history} papers />
    </Section>
  );
}
