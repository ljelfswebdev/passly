import { activityTitle } from "@/lib/classroom/language";
import { answered } from "@/lib/learning/exercises";
import Listening from "../learning/Listening";
import { marks, correction, openTask } from "@/lib/learning/assessment";
import { totals } from "@/lib/classroom/work";
import { dateTime, elapsed } from "@/lib/classroom/time";
import { Grade } from "./TeacherControls";
import { Tag } from "../ui/Shared";

export default function WorkReport({
  work,
  copy: c,
  challenges,
  teacher = false,
  visible = true,
  studio = null,
  instructions = null,
  classCode = null,
}) {
  const lang = teacher && c.lang === "en" ? "en" : "es";
  const summary = totals([work]);
  const objective = work.challenge && marks(work.questions, work.answers);
  return (
    <article className="panel grid min-w-0 gap-5 wrap-anywhere">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="h4">{activityTitle(work.title, c)}</h2>
          <p className="text-sm text-muted">
            {c.attempt} {work.number} ·{" "}
            {work.submitted ? dateTime(work.submitted, lang) : c.progress} · {elapsed(work)}
          </p>
        </div>
        <div className="grid gap-2">
          {objective && work.grades && (
            <Tag>
              {c.correct} · {objective.correct}/{objective.total} · {c.manualReview} ·{" "}
              {Object.keys(work.grades).length}
            </Tag>
          )}
          {summary.total > 0 && (
            <Tag tone="green">
              {summary.correct}/{summary.total} · {summary.percent}
            </Tag>
          )}
          {summary.review > 0 && (
            <Tag tone="gold">
              {c.manualReview} · {summary.review}
            </Tag>
          )}
        </div>
      </div>
      {visible && studio && work.score?.maximum && (
        <b>
          {studio.points} · {work.score.earned}/{work.score.maximum}
        </b>
      )}
      {work.challenge && challenges && (
        <p className="quest-note">
          {challenges.won} · {work.questions.at(-1).outcome || challenges.again}
        </p>
      )}
      {!visible ? (
        <p className="rounded-xl bg-tint p-4">{c.waiting}</p>
      ) : (
        work.questions.map((q, index) => {
          const info = correction(q, work.answers[q.id]);
          const mark = work.grades?.[q.id];
          const repaired = work.results?.[index]?.repaired;
          const correct = mark?.correct ?? info.correct;
          return (
            <div
              className="grid gap-3 border-t border-line pt-4 print:break-inside-avoid"
              key={q.id}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <strong lang="en">
                  {index + 1}. {q.prompt}
                </strong>
                {repaired ? (
                  <Tag tone="gold">
                    {teacher ? c.incorrect + " → " + c.correct : work.gameCopy.fixed}
                  </Tag>
                ) : (
                  <Tag tone={correct === null ? "gold" : correct ? "green" : "grey"}>
                    {correct === null ? c.manualReview : correct ? c.correct : c.incorrect}
                  </Tag>
                )}
              </div>
              {!teacher && work.drafts?.[q.id] && challenges && (
                <p className="whitespace-pre-wrap">
                  <b>{challenges.first} · </b>
                  {work.drafts[q.id]}
                </p>
              )}
              <p className="whitespace-pre-wrap">
                <b>{c.response} · </b>
                {answered(q, work.answers[q.id]) ? info.given : c.unanswered}
              </p>
              {info.answer && (
                <p className="whitespace-pre-wrap">
                  <b>{c.solution} · </b>
                  {info.answer}
                </p>
              )}
              {studio && info.weight && (
                <p>
                  {studio.points} · {info.points}/{info.weight}
                </p>
              )}
              {classCode && q.hasAudio && q.transcript && (
                <Listening
                  attempt={work._id}
                  classCode={classCode}
                  question={q.id}
                  transcript={q.transcript}
                  cue={q.cue}
                  labels={instructions}
                  studio={studio}
                />
              )}
              {lang === "es" && info.reason && <p>{info.reason}</p>}
              {info.feedback?.[lang] && <p className="text-muted">{info.feedback[lang]}</p>}
              {mark?.comment && (
                <p>
                  <b>{c.comment} · </b>
                  {mark.comment}
                </p>
              )}
              {teacher && work.submitted && openTask(q) && (
                <Grade
                  room={work.room}
                  work={work._id}
                  version={work.v}
                  question={q.id}
                  previous={mark}
                  copy={c}
                />
              )}
            </div>
          );
        })
      )}
    </article>
  );
}
