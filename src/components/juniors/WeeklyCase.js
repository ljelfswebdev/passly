import { weeklyCase } from "@/lib/learning/mysteries";
import { requestTime } from "@/lib/clock";
import { Begin } from "../learning/Controls";
import { Action } from "../ui/Shared";
import Link from "../SiteLink";
import Voice from "./Voice";

function shortDate(day) {
  return new Date(day + "T00:00Z").toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default function WeeklyCase({ pack, route, zone, history, juniors }) {
  const current = weeklyCase(pack, route, requestTime(), zone);
  if (!current) return null;
  const records = history.filter((a) => a.mode === "mystery" && a.story?.week);
  const active = records.find((a) => a.story.week === current.week);
  const story = active?.story || current.entry;
  const labels = pack.weekly.labels;
  const saved = records.filter((a) => a.story.week !== current.week);
  const done = active?.completed;
  return (
    <div role="region" id="misterio" aria-label={labels.badge} className="case-hub">
      <div className="case-cover">
        <div className="case-portrait" role="img" aria-label={labels.art} />
        <div className="case-brief">
          <div className="case-tags">
            <span>🔍 {labels.badge}</span>
            <time dateTime={current.week}>{shortDate(current.week)}</time>
          </div>
          <h2>{story.title}</h2>
          <p>{done ? story.ending : story.opening}</p>
          <div className="case-actions">
            {active ? (
              <Action variant="gold" href={(done ? "/resultados/" : "/intentos/") + active._id}>
                {done
                  ? story.prize + " " + labels.solved
                  : pack.copy.continue + " · " + (active.index + 1) + "/4"}
              </Action>
            ) : (
              <Begin gold data={{ mode: "mystery", route }}>
                {labels.begin}
              </Begin>
            )}
            <Voice copy={juniors} text={done ? story.ending : story.opening + " " + labels.rules} />
          </div>
          <p className="case-caption">
            {done ? labels.nextWeek + " · " + shortDate(current.next) : labels.rules}
          </p>
        </div>
      </div>
      {saved.length > 0 && (
        <details className="case-archive">
          <summary>
            {labels.collection} · {saved.length}
          </summary>
          <div className="flex flex-wrap gap-3 pt-3">
            {saved.map((a) => (
              <Link
                key={a._id}
                className="text-link"
                href={(a.completed ? "/resultados/" : "/intentos/") + a._id}
              >
                {a.completed ? a.story.prize : pack.copy.continue} · {a.title} ·{" "}
                {shortDate(a.story.week)}
              </Link>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
