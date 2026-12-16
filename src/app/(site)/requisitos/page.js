import { Section, Head, Action } from "@/components/ui/Shared";
import { Comparison } from "@/components/Marketing";

import { publicCatalogue } from "@/lib/auth";
export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.requirements;
  return { title: copy.title, description: copy.intro, alternates: { canonical: "/requisitos" } };
}
export default async function Page() {
  const {
    profiles,
    settings: { requirements: c, listings },
  } = await publicCatalogue();
  return (
    <Section>
      <Head title={c.title} label={c.label}>
        {c.intro}
      </Head>
      <Comparison profiles={profiles} />
      <div className="panel grid gap-4">
        <h2 className="h4">{c.subtitle}</h2>
        <p className="text-block">{c.copy}</p>
        <a className="text-link" href={c.source}>
          {c.sourceLabel}
        </a>
      </div>
      <div className="flex flex-wrap gap-3">
        <Action href="/simulacros" icon="paper">
          {listings.mocks.title}
        </Action>
        <Action href="/diagnostico" variant="gold">
          {c.button}
        </Action>
      </div>
    </Section>
  );
}
