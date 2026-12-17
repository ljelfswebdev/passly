import Link from "@/components/SiteLink";
import { permitted } from "@/lib/billing/access";
import { mockExams } from "@/lib/learning/mocks";
import Icon from "../ui/Icon";

function count(template, value) {
  return template.replace("{n}", value.toLocaleString("es-ES"));
}

export function JuniorLinks({ level, lessons, papers, copy }) {
  const query = "?ruta=" + level.id;
  const models = mockExams([level], papers);
  const listening = papers.filter((t) => t.hasAudio);
  const total = (items) => items.reduce((sum, item) => sum + item.count, 0);
  const cards = [
    ["book", copy.grammar, count(copy.topics, lessons.length), "/gramatica" + query],
    ["tiles", copy.exercises, count(copy.questions, total(lessons)), "/practicar" + query],
    [
      "paper",
      copy.exams,
      count(copy.examTasks, total(papers.filter((t) => t.mock))),
      "/simulacros" + query,
    ],
    ["headphones", copy.tracks, count(copy.groups, listening.length), "/listening" + query],
  ];
  return (
    <nav aria-label={level.short} className="junior-links">
      {cards.map(([icon, label, details, href]) => (
        <Link key={icon} href={href}>
          <span className="flex w-full items-center justify-between">
            <Icon name={icon} size={29} />
            <Icon name="up" size={20} />
          </span>
          <strong>{icon === "paper" ? models.length + " " + label : label}</strong>
          <span>{details}</span>
        </Link>
      ))}
    </nav>
  );
}

function Entry({ item, user, children }) {
  const open = permitted(item, user);
  return (
    <Link
      className="junior-entry"
      href={(item.kind === "lesson" ? "/gramatica/" : "/simulacros/") + item.slug}
    >
      {children}
      <Icon name={open ? "arrow" : "lock"} size={15} />
    </Link>
  );
}

export function JuniorIndex({ level, lessons, papers, copy, user }) {
  const topics = Map.groupBy(lessons, (t) => t.title.es.split(" · ")[0]);
  const models = mockExams([level], papers);
  return (
    <>
      <div className="grid gap-4" id="gramatica">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h3">
            {copy.grammar} · {level.level}
          </h2>
          <Link className="text-link" href={"/gramatica?ruta=" + level.id}>
            {copy.showAll} ↗
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from(topics, ([concept, group]) => {
            const first = group.find((t) => permitted(t, user)) || group[0];
            return (
              <article key={concept} className="junior-topic">
                <Link
                  href={"/gramatica/" + first.slug}
                  className="flex items-center justify-between gap-3 font-extrabold"
                >
                  {concept}
                  <Icon name="arrow" />
                </Link>
                <div className="flex flex-wrap gap-2">
                  {group.map((t) => (
                    <Entry key={t.id} item={t} user={user}>
                      {t.title.es.split(" · ").slice(1).join(" · ") || t.title.en}
                    </Entry>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <div className="grid gap-4" id="simulacros">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h3">
            {copy.exams} · {level.level}
          </h2>
          <Link className="text-link" href={"/simulacros?ruta=" + level.id}>
            {copy.showAll} ↗
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {models.map(({ title, parts }) => (
            <details className="junior-topic" key={title}>
              <summary className="cursor-pointer font-bold">{title}</summary>
              <div className="mt-3 grid gap-2">
                {parts.map((t) => (
                  <Entry key={t.id} item={t} user={user}>
                    {level.parts[t.component][0]} · {count(copy.questions, t.count)}
                  </Entry>
                ))}
              </div>
            </details>
          ))}
        </div>
      </div>
    </>
  );
}

export function GameShelf({ items, copy, user }) {
  return (
    <details className="junior-shelf">
      <summary className="cursor-pointer font-bold text-secondary">
        {copy.showAll} ({items.length})
      </summary>
      <div className="mt-2 grid max-h-64 gap-2 overflow-y-auto">
        {items.map((t) => (
          <Entry key={t.id} item={t} user={user}>
            {t.title.es || t.title}
          </Entry>
        ))}
      </div>
    </details>
  );
}
