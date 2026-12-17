"use client";
import { useEffect, useRef, useState } from "react";
import Link from "../SiteLink";
import { Begin } from "../learning/Controls";

export default function Daily({ plans, copy: c, homework, initial }) {
  const [time, choose] = useState(initial);
  const plan = useRef(null);
  useEffect(() => {
    if (location.hash !== "#hoy") return;
    plan.current?.focus({ preventScroll: true });
    plan.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  return (
    <div ref={plan} tabIndex={-1} id="hoy" className="panel grid scroll-mt-28 gap-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h4">{c.daily}</h2>
        <Link className="text-link" href="/vocabulario">
          {c.saved}
        </Link>
      </div>
      {homework && (
        <Link href={homework.href} className="rounded-xl bg-tint p-4 font-semibold text-secondary">
          {c.task} · {homework.title} →
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <b className="mr-2 text-sm">{c.time}</b>
        {[5, 15, 30].map((v) => (
          <button
            key={v}
            aria-pressed={time === v}
            onClick={() => choose(v)}
            className="min-h-11 rounded-xl border border-line px-4 font-semibold aria-pressed:bg-brand aria-pressed:text-white"
          >
            {v} min
          </button>
        ))}
      </div>
      {plans[time].length ? (
        plans[time].map((row) => (
          <div
            key={row.source}
            className="flex flex-wrap items-center gap-4 border-t border-line pt-4"
          >
            <div>
              <p className="text-sm font-bold text-secondary">
                {row.reason} · {row.minutes} min
              </p>
              <h3 className="mt-1 text-base font-bold">{row.title}</h3>
            </div>
            <Begin data={row.request} small label={c.practice + " · " + row.title}>
              {c.practice}
            </Begin>
          </div>
        ))
      ) : (
        <Link href="/diagnostico" className="text-link">
          {c.level} →
        </Link>
      )}
    </div>
  );
}
