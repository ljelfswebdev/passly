import { playCopy } from "@/lib/learning/junior-copy";
import { siteDocument } from "@/lib/admin/site";
import { requestTime } from "@/lib/clock";
import { notFound, redirect } from "next/navigation";
import { session } from "@/lib/auth";
import { owned, submit } from "@/lib/learning/attempts";
import { project } from "@/lib/learning/assessment";
import Player from "@/components/learning/Player";
import { Section, Empty } from "@/components/ui/Shared";
export const metadata = { title: "Tu intento", robots: { index: false, follow: false } };
export default async function Page({ params }) {
  const [{ id }, { owner, user }, site] = await Promise.all([params, session(), siteDocument()]);
  const { instructions, studio, juniors } = site.fields;
  let a;
  try {
    a = await owned(id, owner, user);
  } catch (e) {
    if (e.status === 403)
      return (
        <Section>
          <Empty title={e.message} href="/mi-cuenta/suscripcion" cta="Mi suscripción" />
        </Section>
      );
    if (e.status === 404) notFound();
    throw e;
  }
  if (!a.submitted && a.deadline && a.deadline <= requestTime()) a = await submit(id, owner, user);
  if (a.submitted) redirect("/resultados/" + id);
  return (
    <Player
      key={id}
      initial={project(a)}
      challenges={site.challenges?.labels}
      logged={!!user}
      instructions={instructions}
      juniors={juniors}
      playCopy={a.casual ? playCopy(site) : undefined}
      studio={studio}
    />
  );
}
