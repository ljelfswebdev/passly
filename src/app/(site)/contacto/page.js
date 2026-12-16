import { trialAllowed } from "@/lib/trial";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import Link from "@/components/SiteLink";
import { Section, Label } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import PublicForm from "@/components/PublicForm";
import { formRevision } from "@/lib/forms";
import { siteFields } from "@/lib/admin/site";
export async function generateMetadata() {
  const { contact } = await siteFields();
  if (!contact) notFound();
  return {
    title: contact.title,
    description: contact.intro,
    alternates: { canonical: "/contacto" },
  };
}
export default async function Contact() {
  if (!(await trialAllowed())) redirect("/pruebas?next=/contacto");
  const { forms, contact } = await siteFields();
  const form = forms?.items.find((f) => f.id === forms.contact && f.active);
  if (!form || !contact) notFound();
  return (
    <Section layout="grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[.88fr_1.12fr] lg:grid-rows-[auto_1fr] lg:gap-x-16 xl:gap-x-24">
      <div className="grid min-w-0 gap-5 lg:pt-5">
        <Label>{contact.label}</Label>
        <h1 className="max-w-[15ch] wrap-anywhere">{contact.title}</h1>
        <p className="body-large max-w-[45ch] text-muted">{contact.intro}</p>
      </div>
      <div className="panel lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <PublicForm form={form} revision={formRevision(form)} />
      </div>
      <div className="motion-card grid lg:col-start-1 lg:row-start-2 max-w-[470px] justify-items-start gap-3 rounded-panel bg-navy p-6 text-white md:p-8">
        <Icon name="bulb" className="text-tertiary" size={30} />
        <h2 className="h4">{contact.helpTitle}</h2>
        <p className="text-cloud">{contact.helpText}</p>
        <Link
          className="inline-flex min-h-11 items-center gap-2 font-bold text-tertiary hover:underline"
          href="/ayuda"
        >
          {contact.helpButton}
          <Icon name="arrow" />
        </Link>
      </div>
    </Section>
  );
}
