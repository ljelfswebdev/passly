import { trialAllowed } from "@/lib/trial";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { Section } from "@/components/ui/Shared";
import { siteFields } from "@/lib/admin/site";
import { formRevision } from "@/lib/forms";
import PublicForm from "@/components/PublicForm";
export const metadata = { robots: { index: false, follow: false } };
export default async function FormPage({ params }) {
  const { id } = await params;
  const form = (await siteFields()).forms?.items.find((f) => f.id === id && f.active);
  if (!form) notFound();
  if (id !== "derechos" && !(await trialAllowed())) redirect("/pruebas?next=/formularios/" + id);
  return (
    <Section layout="mx-auto max-w-2xl">
      <h1 className="sr-only">{form.name}</h1>
      <div className="panel">
        <PublicForm form={form} revision={formRevision(form)} />
      </div>
    </Section>
  );
}
