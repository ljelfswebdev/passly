import { redirect, notFound } from "next/navigation";
import { project } from "@/lib/learning/assessment";
import { classSession } from "@/lib/classroom/session";
import { studentWork } from "@/lib/classroom/work";
import { released, closed } from "@/lib/classroom/assignments";
import { siteFields } from "@/lib/admin/site";
import { Section, Back } from "@/components/ui/Shared";
import Player from "@/components/learning/Player";
import WorkReport from "@/components/classroom/WorkReport";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }) {
  const { code, work: id } = await params;
  const session = await classSession(code, true);
  const back = "/clase/" + code;
  if (!session.student) redirect(back);
  const { work, assignment } = await studentWork(session, id).catch((error) => {
    if (error.status === 404) notFound();
    throw error;
  });
  const { classroom: c, instructions, studio, juniors } = await siteFields();
  if (!work.submitted) {
    if (closed(assignment)) redirect(back);
    return (
      <Player
        classCode={code}
        initial={project(work)}
        key={work._id}
        instructions={instructions}
        juniors={juniors}
        studio={studio}
      />
    );
  }
  return (
    <Section spacing="small" layout="mx-auto grid max-w-4xl gap-5">
      <Back href={back}>{c.classBack}</Back>
      <h1 className="h3">{assignment.title}</h1>
      <WorkReport
        work={work}
        copy={c}
        studio={studio}
        instructions={instructions}
        classCode={code}
        visible={released(assignment)}
      />
    </Section>
  );
}
