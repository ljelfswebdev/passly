import { isJunior } from "@/lib/learning/juniors";
import StudyLink from "./StudyLink";
import Link from "@/components/SiteLink";
import Icon from "@/components/ui/Icon";
import { permitted } from "@/lib/billing/access";
import { mockExams } from "@/lib/learning/mocks";
import { score } from "@/lib/learning/constants";

function PaperList({ parts, profile, user, recent, comingSoon }) {
  return (
    <div className="mock-papers">
      {parts.map((paper, index) => {
        const attempt = recent.get(paper.id);
        const allowed = permitted(paper, user);
        const resume = allowed && attempt && !attempt.submitted;
        return (
          <StudyLink
            compact
            comingSoon={!allowed && comingSoon}
            className="exam-link"
            key={paper.id}
            href={resume ? "/intentos/" + attempt._id : "/simulacros/" + paper.slug}
          >
            <span>
              {index + 1}. {profile.parts[index][0]}
              <small>
                {paper.minutes} min
                {attempt?.submitted && attempt.score.total > 0 ? " · " + score(attempt.score) : ""}
              </small>
            </span>
            <span className="exam-go shrink-0">
              <Icon
                name={!allowed ? "lock" : attempt?.submitted ? "check" : resume ? "play" : "arrow"}
                size={17}
              />
            </span>
          </StudyLink>
        );
      })}
    </div>
  );
}

export default function MockExams({ profiles, papers, history, user, copy, comingSoon }) {
  const finished = new Set(
    history.filter((a) => a.mode === "paper" && a.submitted).map((a) => a.source),
  );
  const groups = Map.groupBy(mockExams(profiles, papers), (exam) => exam.profile);
  const recent = new Map();
  for (const attempt of history) {
    if (attempt.mode === "paper" && !recent.has(attempt.source))
      recent.set(attempt.source, attempt);
  }
  if (!groups.size) return null;
  return (
    <div className={groups.size > 1 ? "grid items-start gap-5 md:grid-cols-2" : "grid gap-5"}>
      {Array.from(groups, ([profile, exams]) => {
        const pending = exams.find((exam) =>
          exam.parts.some(
            (paper) =>
              permitted(paper, user) && recent.has(paper.id) && !recent.get(paper.id).submitted,
          ),
        );
        const current =
          pending ||
          exams.find((exam) => exam.parts.some((paper) => !recent.has(paper.id))) ||
          exams[0];
        return (
          <article
            key={profile.id}
            className="panel overflow-hidden p-0"
            data-level={profile.level}
          >
            <Link href={"/certificados/" + profile.id} className="listening-heading">
              <Icon name="paper" size={25} />
              <h2 className="h4 grow">{profile.short}</h2>
              <Icon name="arrow" />
            </Link>
            <div className="px-5">
              {exams.map(({ title, parts, minutes }) => {
                if (comingSoon && parts.every((paper) => !permitted(paper, user)))
                  return (
                    <StudyLink
                      key={parts[0].id}
                      compact
                      comingSoon={comingSoon}
                      className="mock-version exam-link"
                    >
                      <span>
                        {title}
                        <small>
                          {minutes} min · {isJunior(profile.id) ? "Juniors" : "Plus"}
                        </small>
                      </span>
                    </StudyLink>
                  );
                const completed = parts.filter((paper) => finished.has(paper.id)).length;
                return (
                  <details
                    key={parts[0].id}
                    className="mock-version"
                    name={"mock-" + profile.id}
                    open={current.parts === parts}
                  >
                    <summary>
                      <span>
                        {title}
                        <small>
                          {minutes} min · {copy.examProgress} {completed}/{parts.length}
                        </small>
                      </span>
                      <span className="ml-auto flex gap-1" aria-hidden="true">
                        {parts.map((paper) => (
                          <i key={paper.id} data-complete={finished.has(paper.id) || undefined} />
                        ))}
                      </span>
                      <Icon name="down" size={19} />
                    </summary>
                    <div id={parts[0].id}>
                      <PaperList
                        comingSoon={comingSoon}
                        parts={parts}
                        profile={profile}
                        user={user}
                        recent={recent}
                      />
                    </div>
                  </details>
                );
              })}
            </div>
          </article>
        );
      })}
    </div>
  );
}
