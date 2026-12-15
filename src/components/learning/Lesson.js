"use client";
import Link from "@/components/SiteLink";
import { useState, useEffect, useId } from "react";
import { readPreference, savePreference } from "@/lib/preferences";
import { preferences } from "@/lib/learning/constants";
import Icon from "../ui/Icon";
export default function Lesson({
  practiceHref = "#practica",
  blocks,
  initial = "es",
  preview = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const indexId = useId();
  const [lang, change] = useState(initial);
  useEffect(() => {
    if (!preview) {
      const v = readPreference("lang");
      if (Object.hasOwn(preferences, v)) change(v);
    }
  }, [preview]);
  const english = lang === "en";
  const title = (
    <span className="lesson-index__title">
      <Icon name="list" size={22} />
      {english ? "In this lesson" : "En esta lección"}
    </span>
  );
  return (
    <div className="lesson">
      <div className="lesson__layout">
        <nav
          className="lesson-index panel"
          lang={english ? "en" : "es"}
          aria-label={english ? "In this lesson" : "En esta lección"}
        >
          <div className="lesson-index__desktop">{title}</div>
          <button
            type="button"
            className="lesson-index__toggle"
            aria-controls={indexId}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {title}
            <Icon name="down" />
          </button>
          <div id={indexId}>
            <ol>
              {blocks.map((b, i) => (
                <li key={i}>
                  <a href={"#" + b.kind}>
                    <span aria-hidden="true">{i + 1}</span>
                    {b.heading[english ? "en" : "es"] || b.heading.es}
                  </a>
                </li>
              ))}
            </ol>
            {!preview && (
              <Link className="btn btn-primary btn-small mt-3" href={practiceHref}>
                {english ? "Practise" : "Practicar"}
                <Icon name="arrow" size={16} />
              </Link>
            )}
          </div>
        </nav>
        <div className="grid min-w-0 gap-5">
          <div
            className="flex flex-wrap gap-1 rounded-xl bg-surface p-1.5 shadow-panel"
            role="group"
            aria-label="Idioma de la explicación"
          >
            {Object.entries(preferences).map(([k, v]) => (
              <button
                key={k}
                className="min-h-11 grow rounded-lg px-3 font-bold aria-pressed:bg-brand aria-pressed:text-white"
                aria-pressed={lang === k}
                onClick={() => {
                  change(k);
                  if (!preview) savePreference("lang", k);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {blocks.map((b, i) => (
            <article id={b.kind} key={i} className="panel grid gap-4">
              <h2 className="h4" lang={lang === "en" ? "en" : "es"}>
                {b.heading[lang === "en" ? "en" : "es"]}
              </h2>
              <div className="divide-y divide-line">
                {b.rows.map((r, n) => (
                  <div
                    key={n}
                    className={
                      "grid gap-3 py-4 first:pt-0 last:pb-0 " +
                      (lang === "both" ? "lesson__parallel" : "")
                    }
                  >
                    {lang !== "en" && <p className="max-w-[65ch] leading-relaxed">{r.es}</p>}
                    {lang !== "es" && (
                      <p lang="en" className="max-w-[65ch] leading-relaxed text-secondary">
                        {r.en}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
