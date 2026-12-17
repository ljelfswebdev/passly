import { Begin } from "../learning/Controls";

export default function LessonGames({ pack, copy }) {
  if (!copy?.tryGame || !pack?.questions.some((q) => q.play?.kind === "memory")) return null;
  const games = [
    ["memory", "single", "easy", "🃏", copy.memory],
    ["picture", "single", "easy", "🎧", copy.picture],
    ["voice", "pairs", "easy", "🧩", copy.matches],
    ["hunt", "gap", "easy", "🔎", copy.hunt],
    ["voice", "arrange", "hard", "🚂", copy.order],
    ["voice", "sort", "medium", "🎯", copy.sort],
  ];
  return (
    <div className="panel grid gap-4">
      <h2 className="h4">{copy.tryGame}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {games.map(([activity, format, stage, icon, label]) => {
          const matches = (q) =>
            q.type === format && q.play?.kind === activity && q.stage === stage;
          if (pack.questions.filter(matches).length < 7) return null;
          return (
            <Begin
              key={format + activity}
              small
              data={{ mode: "focus", topic: pack.topic.id, format, stage, activity, replay: true }}
            >
              <span aria-hidden="true">{icon}</span> {label}
            </Begin>
          );
        })}
      </div>
    </div>
  );
}
