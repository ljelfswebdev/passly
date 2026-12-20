import { siteDocument } from "@/lib/admin/site";
import { requestTime } from "@/lib/clock";
import { weeklyChallenge } from "@/lib/learning/challenges";
import { examLevels } from "@/lib/learning/challenge-fields";
import { Begin } from "./Controls";

export default async function ChallengeCard({ user, history, route: selected }) {
  const route = !selected || selected === "unknown" ? "cambridge-a2-key" : selected;
  const { challenges } = await siteDocument();
  const current = weeklyChallenge(challenges, route, requestTime(), user?.zone);
  if (!current) return null;
  const { entry, week, index } = current;
  const copy = challenges.labels;
  return (
    <article className="exam-quest">
      <div className="quest-stamp" aria-hidden="true">
        <svg viewBox="0 0 132 110" fill="none">
          <path
            d="M10 59Q-3 8 83 16T116 95"
            stroke="#bfffea"
            strokeDasharray="4 6"
            strokeWidth="2"
          />
          <g transform="rotate(-11 65 60)">
            <rect x="20" y="29" width="91" height="65" rx="10" fill="#86f2cb" />
            <path
              d="M21 37L61 64Q66 67 71 63L109 37"
              stroke="#12316d"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="101" cy="30" r="20" fill="#ffb476" stroke="#152e65" strokeWidth="4" />
            <path d="M92 29l6 7 12-13" stroke="#152e65" strokeWidth="4" strokeLinecap="round" />
          </g>
          <path d="M14 17l4 9 10 3-10 3-4 10-3-10-10-3 10-3Z" fill="#ffd673" />
        </svg>
      </div>
      <div className="grid gap-2">
        <strong className="quest-caption">
          {examLevels[route]} · {copy.weekly} · {index + 1}/{challenges.levels[route].length}
        </strong>
        <h2 className="h3" lang="en">
          {entry.title}
        </h2>
        <p>{entry.brief}</p>
        <p className="text-sm">{copy.teaser}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {["writing", "speaking"].map((path) => {
          const saved = history.find(
            (a) => a.route === route && a.challenge?.week === week && a.challenge.path === path,
          );
          return (
            <Begin key={path} data={{ mode: "challenge", route, path }} gold={path === "writing"}>
              {saved && (saved.submitted ? copy.review : copy.resume) + " · "}
              {path === "writing" ? copy.write : copy.speak}
            </Begin>
          );
        })}
      </div>
    </article>
  );
}
