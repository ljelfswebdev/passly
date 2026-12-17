import { coachControls } from "@/lib/learning/coach-labels";
import { pageMeta } from "@/lib/search";
import { publicCatalogue, session, studyHistory } from "@/lib/auth";
import { Section, Label, Action } from "@/components/ui/Shared";
import { Diagnostic } from "@/components/learning/Controls";
import Icon from "@/components/ui/Icon";
export async function generateMetadata() {
  const copy = (await publicCatalogue()).settings.diagnosticPage;
  return pageMeta("/diagnostico", copy.title, copy.intro);
}
export default async function Page() {
  const [
    {
      profiles,
      settings: { diagnosticPage: c, studio },
    },
    { user },
    history,
  ] = await Promise.all([publicCatalogue(), session(), studyHistory()]);
  const { general, startTest } = coachControls(studio);
  const pending = history.find((a) => a.mode === "diagnostic" && !a.submitted);
  return (
    <Section layout="grid items-start gap-5 lg:grid-cols-2 lg:gap-20">
      <div className="grid justify-items-start gap-3 lg:gap-5">
        <Label>{c.label}</Label>
        <h1>{c.title}</h1>
        <p className="body-large max-w-md text-muted">{c.intro}</p>
        {pending && <Action href={"/intentos/" + pending._id}>Continuar test pendiente</Action>}
      </div>
      <div className="lg:row-span-2">
        <Diagnostic
          profiles={profiles}
          initial={user?.route}
          date={user?.examDate}
          level={studio?.level}
          general={general}
          startTest={startTest}
        />
      </div>
      <div className="grid gap-3">
        {c.benefits.map((t) => (
          <span key={t} className="inline-flex items-center gap-3 font-semibold">
            <Icon name="circle" className="text-secondary" />
            {t}
          </span>
        ))}
        <p className="body-small max-w-md text-muted">{c.notice}</p>
      </div>
    </Section>
  );
}
