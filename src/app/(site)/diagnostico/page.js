import { publicCatalogue, session, studyHistory } from "@/lib/auth";
import { Section, Label, Action } from "@/components/ui/Shared";
import { Diagnostic } from "@/components/learning/Controls";
import Icon from "@/components/ui/Icon";
export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.diagnosticPage;
  return { title: copy.title, description: copy.intro, alternates: { canonical: "/diagnostico" } };
}
export default async function Page() {
  const [
    {
      profiles,
      settings: { diagnosticPage: c },
    },
    { user },
    history,
  ] = await Promise.all([publicCatalogue(), session(), studyHistory()]);
  const pending = history.find((a) => a.mode === "diagnostic" && !a.submitted);
  return (
    <Section layout="grid items-start gap-9 lg:grid-cols-2 lg:gap-20">
      <div className="grid justify-items-start gap-6 lg:pt-10">
        <Label>{c.label}</Label>
        <h1>{c.title}</h1>
        <p className="body-large max-w-md text-muted">{c.intro}</p>
        {c.benefits.map((t) => (
          <span key={t} className="inline-flex items-center gap-3 font-semibold">
            <Icon name="circle" className="text-secondary" />
            {t}
          </span>
        ))}
        <p className="body-small max-w-md text-muted">{c.notice}</p>
        {pending && <Action href={"/intentos/" + pending._id}>Continuar test pendiente</Action>}
      </div>
      <Diagnostic profiles={profiles} initial={user?.route} date={user?.examDate} />
    </Section>
  );
}
