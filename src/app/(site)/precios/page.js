import TeacherPlan from "@/components/classroom/TeacherPlan";
import { teacherAccount } from "@/lib/billing/access";
import { Section, Label } from "@/components/ui/Shared";
import { Plans, Faq } from "@/components/Marketing";
import { publicCatalogue, session } from "@/lib/auth";
export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.pricing;
  return { title: copy.title, description: copy.intro, alternates: { canonical: "/precios" } };
}
export default async function Page() {
  const [data, { user }] = await Promise.all([publicCatalogue(), session()]);
  if (teacherAccount(user))
    return (
      <Section>
        <h1 className="sr-only">{data.settings.classroom.teacherPlan}</h1>
        <TeacherPlan data={data} user={user} entry />
      </Section>
    );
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
