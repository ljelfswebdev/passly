import { pageMeta } from "@/lib/search";
import TeacherPlan from "@/components/classroom/TeacherPlan";

import { Section, Label } from "@/components/ui/Shared";
import { Plans, Faq } from "@/components/Marketing";
import { publicCatalogue, session } from "@/lib/auth";
export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.pricing;
  return pageMeta("/precios", copy.title, copy.intro);
}
export default async function Page() {
  const [data, { user }] = await Promise.all([publicCatalogue(), session()]);
  return (
    <>
      <Section layout="grid gap-9">
        <div className="grid justify-items-center gap-4 text-center">
          <Label>{data.settings.pricing.label}</Label>
          <h1>{data.settings.pricing.title}</h1>
          <p className="body-large max-w-[60ch] text-muted">{data.settings.pricing.intro}</p>
        </div>
        <Plans data={data} user={user} />
        <TeacherPlan data={data} user={user} />
      </Section>
      <Section background="white">
        <Faq faq={data.settings.faq} copy={data.settings.homepage} />
      </Section>
    </>
  );
}
