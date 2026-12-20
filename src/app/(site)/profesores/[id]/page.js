import { securityLabels } from "@/lib/classroom/labels";
import { progressToken } from "@/lib/classroom/progress";
import { teacherSettings, activityTitle } from "@/lib/classroom/language";
import { Teaching, Prepared, templates, recommendations } from "@/components/classroom/Teaching";
import Material from "@/components/classroom/Material";
import { reuseTasks } from "@/lib/classroom/reinforcement";
import { notFound, redirect } from "next/navigation";
import Link from "@/components/SiteLink";
import QRCode from "qrcode";
import { publicCatalogue, session, siteUrl } from "@/lib/auth";
import { isTeacher } from "@/lib/billing/access";
import { teacherRoom } from "@/lib/classroom/rooms";
import { assignments, challengeLibrary, mysteryLibrary } from "@/lib/classroom/assignments";
import { summaries } from "@/lib/classroom/work";
import { mockExams, paperSkills } from "@/lib/learning/mocks";
import { store } from "@/lib/db";
import { Section, Action, Tag, Back } from "@/components/ui/Shared";
import {
  RefreshRegister,
  CopyLink,
  Command,
  NameForm,
  Print,
} from "@/components/classroom/TeacherControls";
import Builder from "@/components/classroom/Builder";
import Register from "@/components/classroom/Register";
import WorkReport from "@/components/classroom/WorkReport";
import { dateTime } from "@/lib/classroom/time";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

function library({ profiles, lessons, papers, settings }) {
  const items = [];
  for (const profile of profiles) {
    const level = profile.level || profile.short;
    const matches = (item) => item.routes.includes(profile.id);
    for (const t of lessons.filter(matches))
      items.push({
        id: t.id,
        kind: "grammar",
        level,
        title: settings.classroom.lang === "en" ? t.title.en : t.title.en + " · " + t.title.es,
        shortTitle: t.title.en,
        formats: t.formats || [],
        minutes: t.minutes,
        byStage: t.byStage,
        searchTerms: [t.title.en, t.title.es, t.module].join(" "),
      });
    for (const t of papers.filter(matches))
      items.push({
        id: t.id,
        kind: "paper",
        hash: t.hash,
        level,
        title: t.title,
        count: t.count,
        skills: paperSkills(t, profile),
        minutes: t.minutes,
        activity: t.activity,
        mock: t.mock,
        component: t.component,
        training: t.training,
        access: t.access,
        hasAudio: t.hasAudio,
      });
    for (const group of mockExams([profile], papers))
      items.push({
        id: "mock-" + group.parts[0].id,
        kind: "mock",
        level,
        title: group.title,
        minutes: group.minutes,
        count: group.parts.reduce((total, p) => total + p.count, 0),
        parts: group.parts.map((p) => ({
          id: p.id,
          hash: p.hash,
          level,
          title: p.title,
          count: p.count,
          minutes: p.minutes,
        })),
      });
  }
  return items;
}

export default async function Classroom({ params, searchParams }) {
  const [{ user }, { id }, query] = await Promise.all([session(), params, searchParams]);
  if (!isTeacher(user)) redirect("/profesores");
  const room = await teacherRoom(user, id).catch((e) => {
    if (e.status === 404) notFound();
    throw e;
  });
  const catalogue = await publicCatalogue();
  const data = { ...catalogue, settings: teacherSettings(catalogue.settings, user) };
  const c = data.settings.classroom;
  const base = "/profesores/" + id;
  const url = siteUrl() + "/clase/" + room.code;
  const rows = await assignments(room);
  const current = query.tarea ? rows.find((row) => row._id === query.tarea) : rows[0];
  if (query.tarea && !current) notFound();
  const studio = data.settings.studio;
  if (query.material && current?.tasks.some((task) => ["mystery", "challenge"].includes(task.kind)))
    notFound();
  if (query.material && current && studio)
    return (
      <Material
        assignment={current}
        room={room}
        settings={data.settings}
        query={query}
        base={base}
      />
    );
  if (query.nueva && !room.archived) {
    const { items, label, help } = await mysteryLibrary(data.profiles, c.lang);
    const challenges = await challengeLibrary(data.profiles, c.lang);
    let preset = [];
    if (studio && query.serie) preset = templates(data, query.serie);
    if (studio && current && query.nueva === "plantilla") preset = reuseTasks(current, data) || [];
    if (studio && current && query.nueva === "refuerzo")
      preset = await recommendations(room, current, user, data);
    const title = preset.length
      ? query.nueva === "refuerzo"
        ? studio.follow
        : query.serie
          ? activityTitle(preset[0].title, c)
          : current.title
      : "";
    const labels = data.settings.listings.mocks;
    const skills = {
      ...(studio && { vocabulary: studio.vocabulary, support: studio.support }),
      reading: labels.skillReading,
      writing: labels.skillWriting,
      listening: labels.skillListening,
      speaking: labels.skillSpeaking,
      "use-of-english": labels.skillUse,
    };
    return (
      <Section spacing="small">
        <Back href={base}>{room.name}</Back>
        <p className="text-sm text-muted">
          {c.classPrivacy}{" "}
          <Link className="text-link" href="/privacidad">
            {c.privacyLink}
          </Link>
        </p>
        <h1 className="h2">{c.newAssignment}</h1>
        <Builder
          preset={preset}
          initialAudience={query.nueva === "refuerzo" ? current?.audience : undefined}
          title={title}
          room={id}
          library={[...library(data), ...items, ...challenges]}
          challenges={data.settings.challenges}
          students={room.students.map(({ id, name }) => ({ id, name }))}
          mysteries={items.length ? { label, help } : null}
          copy={c}
          skills={skills}
        />
      </Section>
    );
  }
  if (query.alumno) {
    const student = room.students.find((s) => s.id === query.alumno);
    if (!student) notFound();
    const works = await store().list("classWork", { room: id, student: student.id }, "started", 0);
    return (
      <Section spacing="small" layout="mx-auto grid max-w-4xl gap-5">
        <div className="flex flex-wrap justify-between gap-3 print:hidden">
          <Back href={base + (current ? "?tarea=" + current._id : "")}>{c.classBack}</Back>
          <Print label={c.print} />
        </div>
        <p className="font-bold text-secondary">{room.name}</p>
        <h1 className="h2">{student.name}</h1>
        {!works.length && <p>{c.noWork}</p>}
        {rows.map((task) => {
          const items = works.filter((w) => w.assignment === task._id);
          if (!items.length) return null;
          return (
            <div className="grid gap-4" key={task._id}>
              <h2 className="h3">{task.title}</h2>
              {items.map((work) => (
                <WorkReport studio={studio} key={work._id} work={work} copy={c} teacher />
              ))}
            </div>
          );
        })}
      </Section>
    );
  }
  const works = current ? await summaries(room, { assignment: current._id }) : [];
  return (
    <Section spacing="small" layout="grid min-w-0 grid-cols-1 gap-5">
      <RefreshRegister
        token={progressToken([room], rows, works)}
        room={id}
        assignment={current?._id}
      />
      <Back href="/profesores">{c.dashboard}</Back>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="h2 wrap-anywhere">{room.name}</h1>
        {!room.archived && (
          <Action href={base + "?nueva=1"} icon="plus">
            {c.newAssignment}
          </Action>
        )}
      </div>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start">
        <aside className="grid min-w-0 gap-4 print:hidden">
          {!room.archived && (
            <div className="teacher-banner grid justify-items-center gap-3 rounded-panel bg-navy p-5 text-center text-white">
              <b className="text-sm text-cloud">{c.code}</b>
              <strong className="text-3xl tracking-widest tabular-nums">{room.code}</strong>
              <div
                className="w-36 overflow-hidden rounded-xl"
                aria-hidden="true"
                dangerouslySetInnerHTML={{
                  __html: await QRCode.toString(url, { type: "svg", margin: 2 }),
                }}
              />
              <span className="text-xs wrap-anywhere text-cloud">{url}</span>
              <CopyLink url={url} copy={c} />
            </div>
          )}
          {studio && !room.archived && <Prepared data={data} base={base} />}
          <div className="panel grid gap-2 p-4">
            <h2 className="h5 mb-2">{c.allAssignments}</h2>
            {rows.map((row) => (
              <Link
                key={row._id}
                href={base + "?tarea=" + row._id}
                aria-current={row === current ? "page" : undefined}
                className="grid gap-1 rounded-xl p-3 font-bold wrap-anywhere hover:bg-background aria-[current=page]:bg-tint aria-[current=page]:text-secondary"
              >
                {row.title}
                <small className="font-normal text-muted">{dateTime(row.created, c.lang)}</small>
              </Link>
            ))}
            <a className="text-link mt-2" href={"/api/classes/export?room=" + id} download>
              {c.exportCsv} · {c.all}
            </a>
          </div>
          <details className="panel grid gap-3 p-4">
            <summary className="cursor-pointer font-bold">
              {c.students} · {room.students.length}/50
            </summary>
            {room.students.map((s) => (
              <div
                className="flex flex-wrap justify-between gap-2 border-t border-line py-3"
                key={s.id}
              >
                <Link href={base + "?alumno=" + s.id}>{s.name}</Link>
                {!s.account && (
                  <Command
                    plain
                    endpoint="manage"
                    values={{ room: id, action: "revoke", student: s.id }}
                  >
                    {c.endGuest || securityLabels.endGuest[c.lang === "en" ? 0 : 1]}
                  </Command>
                )}
                <Command
                  plain
                  endpoint="manage"
                  values={{ room: id, action: "remove", student: s.id }}
                  confirmText={c.removeInfo}
                >
                  {c.removeStudent}
                </Command>
              </div>
            ))}
          </details>
          <details className="panel grid gap-3 p-4">
            <summary className="cursor-pointer font-bold">{c.duplicate}</summary>
            <div className="mt-3">
              <NameForm room={id} initial={room.name} copy={c} />
            </div>
          </details>
          {!room.archived && (
            <>
              <Command
                endpoint="manage"
                values={{ room: id, action: room.locked ? "unlock" : "lock" }}
              >
                {room.locked
                  ? c.unlockRoom || securityLabels.unlockRoom[c.lang === "en" ? 0 : 1]
                  : c.lockRoom || securityLabels.lockRoom[c.lang === "en" ? 0 : 1]}
              </Command>
              <Command
                endpoint="manage"
                values={{ room: id, action: "revoke-all" }}
                confirmText={c.endGuests || securityLabels.endGuests[c.lang === "en" ? 0 : 1]}
              >
                {c.endGuests || securityLabels.endGuests[c.lang === "en" ? 0 : 1]}
              </Command>
            </>
          )}
          {!room.archived && (
            <Command
              endpoint="manage"
              values={{ room: id, action: "rotate" }}
              confirmText={c.rotateInfo}
            >
              {c.rotate}
            </Command>
          )}
          <Command
            endpoint="manage"
            values={{ room: id, action: room.archived ? "restore" : "archive" }}
            confirmText={room.archived ? null : c.confirmArchive}
          >
            {room.archived ? c.restore : c.archive}
          </Command>
        </aside>
        <div className="grid min-w-0 gap-5">
          {room.archived && <Tag tone="grey">{c.archived}</Tag>}
          {current ? (
            <>
              {studio && (
                <Teaching
                  user={user}
                  room={room}
                  assignment={current}
                  works={works}
                  data={data}
                  base={base}
                />
              )}
              <Register
                challenges={data.settings.challenges}
                room={room}
                assignment={current}
                works={works}
                copy={c}
              />
            </>
          ) : (
            <div className="panel grid min-h-64 place-content-center justify-items-center gap-4 text-center">
              <h2 className="h4">{c.emptyAssignments}</h2>
              {!room.archived && (
                <Action href={base + "?nueva=1"} icon="plus">
                  {c.newAssignment}
                </Action>
              )}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
