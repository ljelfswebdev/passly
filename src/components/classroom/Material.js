import Dinosaur from "../juniors/Dinosaur";
import { activityTitle } from "@/lib/classroom/language";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "../SiteLink";
import { Section, Back } from "../ui/Shared";
import { Print } from "./TeacherControls";
import { questionsFor } from "@/lib/classroom/assignments";
import { solution } from "@/lib/learning/assessment";
import { freeze } from "@/lib/learning/attempts";
import { questionImageAlt } from "@/lib/learning/exercises";

function Exercise({ q, number, answers, show, src, lang }) {
  const choices = q.options?.map((o) => o.text) || q.tiles || q.cards || q.replacements;
  return (
    <article className="grid min-w-0 gap-3 border-t border-line py-5 break-inside-avoid wrap-anywhere">
      {show && q.passage && <p className="whitespace-pre-line">{q.passage}</p>}
      {q.image && (
        <Image
          src={q.image}
          alt={questionImageAlt(q)}
          width={820}
          height={330}
          className="h-auto w-full object-contain"
        />
      )}
      {q.hasAudio && (
        <audio
          controls
          preload="none"
          className="w-full print:hidden"
          src={src}
          aria-label={q.group}
        />
      )}
      <h3 className="text-lg font-bold whitespace-pre-line">
        {number}. {q.prompt}
      </h3>
      {q.play?.kind === "paint" && <Dinosaur part={q.play.part} />}
      {q.play?.kind === "hunt" && (
        <pre className="font-mono text-xl tracking-widest">{q.play.grid.join("\n")}</pre>
      )}
      {q.left && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            {q.left.map((word, i) => (
              <p key={i}>{word}</p>
            ))}
          </div>
          <div>
            {q.right.map((word, i) => (
              <p key={i}>{word}</p>
            ))}
          </div>
        </div>
      )}
      {q.labels && <b>{q.labels.join(" / ")}</b>}
      {choices && <p>{choices.join("   ·   ")}</p>}
      {answers ? (
        <div className="grid gap-2 rounded-xl bg-tint p-4">
          <strong className="whitespace-pre-line">{solution(q)}</strong>
          <p>{q.feedback[lang]}</p>
          {q.transcript && <p>{q.transcript}</p>}
        </div>
      ) : (
        <div className={"border-b border-line " + (q.type === "writing" ? "h-52" : "h-8")} />
      )}
    </article>
  );
}
export default async function Material({ assignment, room, settings, query, base }) {
  const c = settings.studio;
  const mode = query.material;
  if (!["sheet", "key", "present", "plan"].includes(mode)) notFound();
  const url = base + "?tarea=" + assignment._id;
  const present = mode === "present";
  const minutes = [30, 45, 60].includes(Number(query.min)) ? Number(query.min) : 45;
  const timings = [5, Math.round(minutes / 4), 0, 5];
  timings[2] = minutes - timings[1] - 10;
  const index = Number(query.paso || 0);
  const total = assignment.tasks.reduce((sum, t) => sum + t.count, 0);
  if (!Number.isInteger(index) || index < 0 || index >= total) notFound();
  let start = 0;
  const groups = [];
  for (const task of assignment.tasks) {
    const offset = start;
    start += task.count;
    if (mode === "plan" || (present && (index < offset || index >= start))) continue;
    const { questions } = await questionsFor(task, settings);
    groups.push({ offset, task, questions });
  }
  return (
    <Section spacing="small" layout="mx-auto grid max-w-4xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Back href={url}>{settings.classroom.classBack}</Back>
        <Print label={c.print} />
      </div>
      <h1 className="h3">{assignment.title}</h1>
      <p className="font-bold text-secondary">
        {c[mode]} ·{" "}
        {present ? index + 1 + " / " + total : total + " " + settings.classroom.questions}
      </p>
      {mode === "plan" && (
        <>
          <div className="flex flex-wrap gap-2 print:hidden">
            {[30, 45, 60].map((m) => (
              <Link
                key={m}
                href={url + "&material=plan&min=" + m}
                aria-current={minutes === m ? "page" : undefined}
                className="rounded-lg border border-line px-4 py-2 font-bold aria-[current]:bg-brand aria-[current]:text-white"
              >
                {m} min
              </Link>
            ))}
          </div>
          <h2 className="h4">{minutes} min</h2>
          <ul className="list-disc pl-5">
            {assignment.tasks.map((t) => (
              <li key={t.id}>{activityTitle(t.title, settings.classroom)}</li>
            ))}
          </ul>
          {["starter", "guided", "solo", "close"].map((key, i) => (
            <div className="panel grid gap-3 p-4 sm:grid-cols-[6rem_1fr]" key={key}>
              <strong>{timings[i]} min</strong>
              <p>{c[key]}</p>
            </div>
          ))}
          <Link href={url + "&material=present"} className="btn btn-primary print:hidden">
            {c.present}
          </Link>
        </>
      )}
      {present && (
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          {index > 0 && (
            <Link className="text-link" href={url + "&material=present&paso=" + (index - 1)}>
              ← {c.previous}
            </Link>
          )}
          <Link
            className="btn btn-primary btn-small"
            href={url + "&material=present&paso=" + index + (query.respuesta ? "" : "&respuesta=1")}
          >
            {query.respuesta ? c.sheet : c.review}
          </Link>
          {index + 1 < total && (
            <Link className="text-link" href={url + "&material=present&paso=" + (index + 1)}>
              {c.next} →
            </Link>
          )}
        </div>
      )}
      {groups.map(({ task, questions, offset }) => (
        <div
          className="panel grid gap-4 p-5 print:border-0 print:p-0 print:shadow-none"
          key={task.id}
        >
          <h2 className="h4">{activityTitle(task.title, settings.classroom)}</h2>
          {questions.map((q, i) =>
            present && index !== offset + i ? null : (
              <Exercise
                key={q.id}
                lang={settings.classroom.lang || "es"}
                number={offset + i + 1}
                q={freeze(q)}
                show={present || !i || q.passage !== questions[i - 1].passage}
                answers={mode === "key" || (present && query.respuesta === "1")}
                src={
                  "/api/classes/audio?" +
                  new URLSearchParams({
                    room: room._id,
                    assignment: assignment._id,
                    task: task.id,
                    question: q.id,
                  })
                }
              />
            ),
          )}
        </div>
      ))}
    </Section>
  );
}
