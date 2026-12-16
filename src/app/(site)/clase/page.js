import { siteFields } from "@/lib/admin/site";
import { Section } from "@/components/ui/Shared";
import { CodeForm } from "@/components/classroom/Student";

export async function generateMetadata() {
  const { classroom } = await siteFields();
  return {
    title: classroom?.studentCta,
    description: classroom?.joinHelp,
    alternates: { canonical: "/clase" },
  };
}
export default async function Page() {
  const { classroom: c } = await siteFields();
  return (
    <Section layout="mx-auto grid max-w-lg gap-5">
      <div className="panel grid gap-5">
        <h1 className="h3">{c.studentCta}</h1>
        <p>{c.joinHelp}</p>
        <CodeForm copy={c} />
      </div>
    </Section>
  );
}
