"use client";
import { useState } from "react";
import Link from "@/components/SiteLink";
import Icon from "../ui/Icon";
import { Action } from "../ui/Shared";

export function Planner({ week, goal }) {
  const { today, days, due, active } = week;
  const [date, select] = useState(today);
  const d = days.find((d) => d.key === date) || days.find((d) => d.key === today);
  return (
    <div className="panel grid content-start gap-4 p-5 xl:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h5 flex items-center gap-2">
          <Icon name="calendar" className="text-secondary" />
          Tu semana
        </h2>
        <Link href="/mi-cuenta/perfil" className="text-sm font-semibold text-secondary">
          Objetivo · {active}/{goal} días
        </Link>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Días de esta semana">
        {days.map((day) => (
          <button
            key={day.key}
            className="study-day"
            type="button"
            onClick={() => select(day.key)}
            aria-pressed={d.key === day.key}
            aria-current={today === day.key ? "date" : undefined}
            aria-label={day.full + " · " + day.count + " sesiones"}
          >
            <span className="text-xs">{day.label}</span>
            <strong>{Number(day.key.slice(-2))}</strong>
            <span className="h-1.5">
              {day.count > 0 && <span className="block size-1.5 rounded-full bg-tertiary" />}
            </span>
          </button>
        ))}
      </div>
      <div aria-live="polite" className="grid gap-2">
        <h3 className="text-sm font-bold">
          {date === today ? "Hoy · " : ""}
          {d.full}
        </h3>
        {d.results.map((row) => (
          <Link
            key={row.href}
            href={row.href}
            className="flex items-center gap-2 rounded-xl bg-success/5 p-3 text-sm font-semibold hover:bg-tint"
          >
            <Icon name="circle" className="text-success" size={16} />
            <span className="grow">{row.title}</span>
            <span>{row.total ? row.correct + "/" + row.total : "Revisar"}</span>
          </Link>
        ))}
        {d.count > 3 && (
          <Link className="text-link text-sm" href="/mi-cuenta/ejercicios">
            Ver historial
          </Link>
        )}
        {date < today && !d.count && (
          <p className="rounded-xl bg-background p-4 text-sm text-muted">
            Sin sesiones completadas.
          </p>
        )}
        {date >= today && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background p-3">
              <span className="grid">
                <b className="text-sm">{d.title}</b>
                <span className="text-xs text-muted">Práctica sugerida</span>
              </span>
              <Action size="small" href={"/practicar?tipo=" + d.format}>
                Elegir tema
              </Action>
            </div>
            {date === today && due > 0 && (
              <Link className="text-link py-1 text-sm" href="/mi-cuenta/errores">
                Repasos pendientes · {due}
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
