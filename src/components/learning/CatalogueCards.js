"use client";
import StudyLink from "./StudyLink";
import { Tag } from "../ui/Shared";
import Icon from "../ui/Icon";

// Send each card's display data once. Initial HTML is still rendered on the server.
export default function CatalogueCards({ items, papers, root, suffix, comingSoon }) {
  return (
    <div className="catalogue-grid grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((t) => (
        <StudyLink
          comingSoon={t.locked && comingSoon}
          key={t.slug}
          data-level={t.level}
          href={root + "/" + t.slug + suffix}
          className="panel group flex flex-col gap-4 p-6 transition hover:-translate-y-1 hover:border-secondary hover:shadow-lift"
        >
          <div className="flex items-center justify-between">
            <span className="level-icon inline-grid size-11 place-items-center rounded-xl bg-tint text-secondary">
              <Icon name={t.hasAudio ? "headphones" : papers ? "paper" : "book"} />
            </span>
            <Tag tone={t.free ? "blue" : "gold"}>
              {t.locked && <Icon name="lock" size={14} />}
              {t.free ? "Gratis" : t.plan}
            </Tag>
          </div>
          <div className="grid gap-1">
            <span className="body-small font-semibold text-muted">{t.group}</span>
            <h2 className="h4" lang="en">
              {t.title}
            </h2>
            <p className="text-muted">{t.description}</p>
          </div>
          <div className="mt-auto grid gap-3 pt-2">
            {papers ? (
              <p className="body-small">
                {t.detail} min · {t.total} tareas
                {t.last ? " · Último " + t.last : ""}
              </p>
            ) : (
              <>
                <p className="body-small">
                  {t.detail} · {t.total} preguntas · {t.done}/4 niveles
                </p>
                <progress aria-label="Niveles completados" max={4} value={t.done} />
              </>
            )}
            <span
              aria-hidden={t.locked && comingSoon ? true : undefined}
              className="mt-1 flex items-center justify-between font-bold text-secondary"
            >
              {t.locked
                ? "Ver contenido " + t.plan
                : t.complete
                  ? "Volver a practicar"
                  : papers
                    ? "Ver simulacro"
                    : "Ver tema"}
              <Icon name="arrow" className="transition group-hover:translate-x-1" />
            </span>
          </div>
        </StudyLink>
      ))}
    </div>
  );
}
