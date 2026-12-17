import { notFound, redirect } from "next/navigation";
import { session, publicCatalogue, studyHistory } from "@/lib/auth";
import { earnedCertificates } from "@/lib/learning/insights";
import { coachControls } from "@/lib/learning/coach-labels";
import { fmt } from "@/lib/learning/constants";
import { Section, Brand } from "@/components/ui/Shared";
import { Print } from "@/components/classroom/TeacherControls";
import Link from "@/components/SiteLink";

export const metadata = { title: "Passly", robots: { index: false, follow: false } };

export default async function Award({ searchParams }) {
  const { user } = await session();
  if (!user) redirect("/login?next=/mi-cuenta");
  const [data, history, query] = await Promise.all([
    publicCatalogue(),
    studyHistory(),
    searchParams,
  ]);
  const award = earnedCertificates(data, history).find((item) => query[item.kind] === item.id);
  if (!award) notFound();
  const c = coachControls(data.settings.studio);
  return (
    <Section layout="mx-auto grid max-w-3xl gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/mi-cuenta" className="text-link">
          ← Mi cuenta
        </Link>
        <Print label={c.printAward} />
      </div>
      <article className="grid justify-items-center gap-7 rounded-panel border-4 border-brand bg-surface px-5 py-12 text-center print:break-inside-avoid">
        <Brand descriptor={data.settings.general.descriptor} />
        <h1 className="h2">{c.certificate}</h1>
        <strong className="h3 text-secondary">{user.name}</strong>
        <p className="h4">{award.title}</p>
        <p>{fmt(award.date, user.zone)}</p>
        <p className="max-w-md text-sm text-muted">{data.settings.studio?.scale}</p>
      </article>
    </Section>
  );
}
