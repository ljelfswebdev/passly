import { activityTitle } from "@/lib/classroom/language";
import Link from "../SiteLink";
import { needsPractice, reuseTasks, paperFollowUp } from "@/lib/classroom/reinforcement";
import { coachControls } from "@/lib/learning/coach-labels";
import { classroomFormat } from "@/lib/classroom/planning";
import { challengeLibrary, exerciseOptions, questionsFor } from "@/lib/classroom/assignments";
import { teachingFormats } from "@/lib/classroom/planning";
import { stages } from "@/lib/learning/constants";
import { summaries } from "@/lib/classroom/work";

export function templates(data, deck) {
  return data.papers
    .filter((p) => p.deck === deck && ["vocabulary", "recall", "dictation"].includes(p.training))
    .map((p) => ({ id: p.id, title: p.title, count: p.count }));
}

async function teachingPriorities(room, assignment, works, data) {
  const issues = needsPractice(room, assignment, works).slice(0, 4);
  return Promise.all(
    issues.map(async (issue) => {
      const { task, hardest } = issue;
      // Personalised turns at the same position may be different for every pupil.
      if (["mystery", "challenge"].includes(task.kind)) return { ...issue, prompts: [] };
      const { questions } = await questionsFor(task, data.settings);
      const prompts = hardest.flatMap(([index, count]) => {
        const q = questions[index];
        if (!q) return [];
        return [
          {
            index,
            count,
            prompt: q.prompt,
            format: classroomFormat(q),
            explanation: q.feedback?.[data.settings.classroom.lang === "en" ? "en" : "es"],
          },
        ];
      });
      return { ...issue, prompts };
    }),
  );
}

export async function recommendations(room, assignment, user, data, works, prepared) {
  const issues =
    prepared ||
    (await teachingPriorities(
      room,
      assignment,
      works || (await summaries(room, { assignment: assignment._id })),
      data,
    ));
  const followUps = issues.some(({ task }) => task.kind === "challenge")
    ? await challengeLibrary(data.profiles, data.settings.classroom.lang)
    : [];
  const tasks = [];
  for (const row of issues) {
    const task = row.task;
    if (task.kind === "challenge") {
      const boost = followUps.find((item) => item.route === task.route && item.path === "boost");
      if (boost && !tasks.some((t) => t.id === boost.id)) tasks.push(boost);
      continue;
    }
    if (task.kind === "paper") {
      const item = paperFollowUp(task, assignment, data);
      if (item && !tasks.some((t) => t.id === item.id)) tasks.push(item);
      continue;
    }
    const lesson = data.lessons.find((l) => l.id === task.source);
    if (!lesson) continue;
    const { options, hash } = await exerciseOptions(user, { room: room._id, id: lesson.id });
    const stage = task.stage === "selfTest" ? "medium" : task.stage;
    const choices = options[stage];
    const frequent = row.prompts[0]?.format;
    const option =
      choices.find(
        (o) => o.format === frequent && (o.format !== task.format || o.counts.length > 1),
      ) ||
      choices.find((o) => o.format === task.format && o.counts.length > 1) ||
      choices.find((o) => o.format && o.format !== task.format) ||
      choices[0];
    if (!option || tasks.some((t) => t.id === task.source)) continue;
    const round =
      option.format === task.format ? ((task.round || 0) + 1) % option.counts.length : 0;
    tasks.push({
      id: task.source,
      stage,
      format: option.format,
      round,
      hash,
      count: option.counts[round],
      title: [
        lesson.title.en,
        stages[stage],
        teachingFormats(data.settings.classroom)[option.format],
        round + 1,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return tasks;
}
export async function Teaching({ room, assignment, works, data, base, user }) {
  const c = data.settings.studio;
  const url = base + "?tarea=" + assignment._id;
  const issues = await teachingPriorities(room, assignment, works, data);
  const labels = coachControls(c, data.settings.classroom.lang === "en");
  const suggested = room.archived
    ? []
    : await recommendations(room, assignment, user, data, works, issues);
  const printable = !assignment.tasks.some((task) => ["mystery", "challenge"].includes(task.kind));
  if (!printable && !issues.length) return null;
  return (
    <div className="panel grid min-w-0 gap-4 p-5 print:hidden">
      <h2 className="h4">{c.tools}</h2>
      <div className="flex flex-wrap gap-2">
        {printable &&
          ["sheet", "key", "present", "plan"].map((tool) => (
            <Link
              key={tool}
              className="btn btn-primary-outline btn-small"
              href={url + "&material=" + tool}
            >
              {c[tool]}
            </Link>
          ))}
        {!room.archived && reuseTasks(assignment, data) && (
          <Link href={url + "&nueva=plantilla"} className="btn btn-primary-outline btn-small">
            {c.reuse}
          </Link>
        )}
      </div>
      {issues.length > 0 && (
        <>
          <h3 className="h5">{c.weakness}</h3>
          {issues.map(({ task, missed, total, prompts }) => (
            <div key={task.id} className="grid gap-1 border-t border-line pt-3">
              <strong>{activityTitle(task.title, data.settings.classroom)}</strong>
              <span>
                {missed}/{total} {c.missed}
              </span>
              {prompts.map((item) => (
                <details key={item.index} className="rounded-lg bg-tint p-3">
                  <summary className="cursor-pointer font-semibold text-secondary">
                    #{item.index + 1} · {item.count}/{total} · {labels.mistakes}
                  </summary>
                  <p className="mt-2 font-medium">{item.prompt}</p>
                  {item.explanation && <p className="mt-2 text-sm">{item.explanation}</p>}
                </details>
              ))}
            </div>
          ))}
          {suggested.length > 0 && (
            <div className="grid gap-2">
              <h3 className="h5">{labels.suggestion}</h3>
              {suggested.map((task) => (
                <span key={task.id}>
                  {activityTitle(task.title, data.settings.classroom)} · {task.count}
                </span>
              ))}
            </div>
          )}
          {!room.archived && suggested.length > 0 && (
            <Link href={url + "&nueva=refuerzo"} className="btn btn-primary justify-self-start">
              {c.follow}
            </Link>
          )}
        </>
      )}
    </div>
  );
}
export function Prepared({ data, base }) {
  const c = data.settings.studio;
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer font-bold">{c.templates}</summary>
      {data.profiles.map((profile) => (
        <details className="mt-3" key={profile.id}>
          <summary className="cursor-pointer font-semibold text-secondary">{profile.title}</summary>
          <div className="mt-2 grid gap-2">
            {data.papers
              .filter((p) => p.training === "vocabulary" && p.routes[0] === profile.id)
              .map((p) => (
                <Link
                  key={p.id}
                  className="rounded-lg bg-tint p-3 text-sm font-semibold"
                  href={base + "?nueva=1&serie=" + p.deck}
                >
                  {activityTitle(p.title, data.settings.classroom)}
                </Link>
              ))}
          </div>
        </details>
      ))}
    </details>
  );
}
