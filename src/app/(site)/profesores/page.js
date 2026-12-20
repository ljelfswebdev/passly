import { siteDocument } from "@/lib/admin/site";
import { teacherSettings } from "@/lib/classroom/language";
import { pageMeta } from "@/lib/search";
import { session, publicCatalogue } from "@/lib/auth";
import { isTeacher } from "@/lib/billing/access";
import { teacherRooms } from "@/lib/classroom/rooms";
import { dashboardData, progressToken } from "@/lib/classroom/progress";
import { register, totals } from "@/lib/classroom/work";
import TeacherPlan from "@/components/classroom/TeacherPlan";
import { NameForm, Command, RefreshRegister } from "@/components/classroom/TeacherControls";
import { Section, Tag, Label, Action } from "@/components/ui/Shared";
import Link from "@/components/SiteLink";
import Icon from "@/components/ui/Icon";
import { notFound } from "next/navigation";

export async function generateMetadata() {
  const [{ user }, data] = await Promise.all([session(), publicCatalogue()]);
  const copy = data.settings.classroom;
  const meta = pageMeta("/profesores", copy?.teacherPlan, copy?.teacherIntro);
  return { ...meta, robots: { index: !user, follow: false } };
}
function RoomCard({ room, dashboard, copy: c }) {
  const tasks = dashboard.tasks.filter((task) => task.room === room._id);
  const last = tasks[0];
  const works = dashboard.works.filter((w) => w.room === room._id);
  const rows = last ? register(room, last, works) : [];
  const done = rows.filter((r) => r.completed === last.tasks.length).length;
  const average = totals(rows.flatMap((row) => row.cells.map((cell) => cell.done)));
  return (
    <article className="panel grid min-w-0 gap-4">
      <Link href={"/profesores/" + room._id} className="group grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tag>{room.archived ? c.archived : c.code + " · " + room.code}</Tag>
          <Icon name="arrow" className="text-secondary transition group-hover:translate-x-1" />
        </div>
        <h2 className="h4 wrap-anywhere">{room.name}</h2>
        <p className="text-sm text-muted">
          {room.students.length} {c.students} · {tasks.length} {c.assignments}
        </p>
        {last && (
          <div className="grid gap-2 rounded-xl bg-tint p-4">
            <strong className="wrap-anywhere">{last.title}</strong>
            <progress className="w-full" max={rows.length || 1} value={done} />
            <p className="text-sm">
              {c.completed} · {done}/{rows.length} · {c.average} {average.percent}
            </p>
          </div>
        )}
      </Link>
      {room.archived && (
        <Command endpoint="manage" values={{ room: room._id, action: "restore" }}>
          {c.restore}
        </Command>
      )}
    </article>
  );
}

export default async function Teachers() {
  const [{ user }, data] = await Promise.all([session(), publicCatalogue()]);
  const c = teacherSettings(data.settings, user).classroom;
  if (!c) notFound();
  if (!isTeacher(user))
    return (
      <Section layout="grid gap-5">
        <h1 className="sr-only">{c.teacherPlan}</h1>
        <TeacherPlan data={data} user={user} entry />
      </Section>
    );
  const { adventures } = await siteDocument();
  const rooms = await teacherRooms(user);
  const dashboard = await dashboardData(rooms);
  const active = rooms.filter((r) => !r.archived);
  const archived = rooms.filter((r) => r.archived);
  return (
    <Section spacing="small" layout="grid min-w-0 gap-6">
      <RefreshRegister token={progressToken(rooms, dashboard.tasks, dashboard.works)} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid gap-2">
          <Label>{c.teacherPlan}</Label>
          <h1>{c.dashboard}</h1>
        </div>
        <Action href="/mi-cuenta" variant="outline" icon="user">
          {user.name}
        </Action>
      </div>
      {adventures && (
        <div className="panel grid gap-3">
          <h2 className="h4">{adventures.copy.team}</h2>
          <p>{adventures.copy.swap}</p>
          <div className="flex flex-wrap gap-2">
            {data.profiles
              .filter((p) => adventures.levels[p.id])
              .map((level) => (
                <Action key={level.id} href={"/juniors?ruta=" + level.id + "#equipos"}>
                  {level.short}
                </Action>
              ))}
          </div>
        </div>
      )}
      <div className="panel grid items-center gap-5 md:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-tint text-secondary">
            <Icon name="cap" size={27} />
          </span>
          <strong className="h4">{active.length}/20</strong>
        </div>
        {active.length < 20 && <NameForm copy={c} />}
      </div>
      {!active.length && <p className="text-muted">{c.emptyClasses}</p>}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {active.map((room) => (
          <RoomCard dashboard={dashboard} key={room._id} room={room} copy={c} />
        ))}
      </div>
      {!!archived.length && (
        <details>
          <summary className="cursor-pointer font-bold">
            {c.archived} ({archived.length})
          </summary>
          <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {archived.map((room) => (
              <RoomCard dashboard={dashboard} key={room._id} room={room} copy={c} />
            ))}
          </div>
        </details>
      )}
    </Section>
  );
}
