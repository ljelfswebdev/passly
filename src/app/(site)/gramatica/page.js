import { listingMeta } from "@/lib/search";
import { Section, Head, Action } from "@/components/ui/Shared";
import { Catalog } from "@/components/learning/Catalogue";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
export async function generateMetadata({ searchParams }) {
  const data = await publicCatalogue();
  return listingMeta(
    "/gramatica",
    data.settings.listings.grammar,
    await searchParams,
    Math.ceil(data.lessons.length / 24),
  );
}
export default async function Page({ searchParams }) {
  const [data, history, { user }, params] = await Promise.all([
    publicCatalogue(),
    studyHistory(),
    session(),
    searchParams,
  ]);
  const copy = data.settings.listings.grammar;
  return (
    <Section>
      <Head
        label={copy.label}
        title={copy.title}
        aside={
          <Action
            href={params.ruta ? "/practicar?ruta=" + encodeURIComponent(params.ruta) : "/practicar"}
          >
            Ir a práctica
          </Action>
        }
      >
        {copy.intro}
      </Head>
      <Catalog data={data} params={params} user={user} history={history} />
    </Section>
  );
}
