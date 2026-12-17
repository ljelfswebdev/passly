"use client";
import { useEffect, useState, createContext, useContext, useRef } from "react";
import { usePathname } from "next/navigation";
import Icon from "../ui/Icon";
const timerKey = "politest:study-timer";
import { initialTimer, restoreTimer, remaining, setMinutes, time } from "@/lib/learning/timer";
const TimerState = createContext(null);
export function TimerProvider({ children }) {
  const [t, set] = useState(initialTimer);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(timerKey) || "null");
      if (saved) set(restoreTimer(saved));
    } catch {}
  }, []);
  useEffect(() => {
    if (!t.until) return;
    const tick = setInterval(
      () =>
        set((current) => {
          const left = remaining(current);
          return { ...current, left, until: left ? current.until : null };
        }),
      500,
    );
    return () => clearInterval(tick);
  }, [t.until]);
  function update(next) {
    set(next);
    try {
      sessionStorage.setItem(timerKey, JSON.stringify(next));
    } catch {}
  }
  function reset(minutes, mode = t.mode) {
    update(setMinutes(t, minutes, mode));
  }
  return <TimerState.Provider value={{ t, update, reset }}>{children}</TimerState.Provider>;
}
export function StudyDock() {
  const path = usePathname();
  return (
    <TimerDock key={path} inline={/^\/(diagnostico|intentos|resultados|clase)(\/|$)/.test(path)} />
  );
}

function TimerDock({ inline }) {
  const { t } = useContext(TimerState);
  const [open, show] = useState(false);
  const [mounted, mount] = useState(false);
  const trigger = useRef(null),
    root = useRef(null);
  function close() {
    show(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    const outside = (e) => {
      if (!root.current?.contains(e.target)) show(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <div ref={root} className="study-dock" data-inline={inline || undefined}>
      <button
        ref={trigger}
        type="button"
        className="study-trigger"
        aria-expanded={open}
        aria-controls="study-panel"
        data-running={!!t.until}
        aria-label={(open ? "Minimizar" : "Abrir") + " temporizador de estudio · " + time(t)}
        onClick={() => {
          mount(true);
          show(!open);
        }}
      >
        <Icon name={open ? "down" : "clock"} size={20} />
        <span>{time(t)}</span>
      </button>
      <div
        id="study-panel"
        role="region"
        aria-label="Temporizador de estudio"
        inert={!open}
        className="study-popover"
      >
        {mounted && <StudyTimer onClose={close} />}
      </div>
      <span className="sr-only" role="status">
        {t.left === 0 ? "Intervalo completado" : ""}
      </span>
    </div>
  );
}
export function StudyTimer({ onClose }) {
  const { t, update, reset } = useContext(TimerState);
  return (
    <div className="panel grid content-start gap-3 p-5 xl:p-6">
      <h2 className="h5 flex items-center gap-2">
        <Icon name="clock" className="text-secondary" />
        Tiempo de estudio
        {onClose && (
          <button
            className="ml-auto grid size-10 place-items-center rounded-lg hover:bg-background"
            type="button"
            aria-label="Cerrar temporizador"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </h2>
      <div
        className="flex rounded-xl bg-background p-1 text-sm font-bold"
        role="group"
        aria-label="Intervalo"
      >
        {[
          ["study", "Estudio"],
          ["rest", "Descanso"],
        ].map(([m, label]) => (
          <button
            key={m}
            type="button"
            className="min-h-10 flex-1 rounded-lg aria-pressed:bg-surface aria-pressed:text-secondary aria-pressed:shadow-sm"
            aria-pressed={t.mode === m}
            onClick={() => {
              if (t.mode !== m) reset(t[m], m);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid justify-items-center gap-1">
        <strong
          role="timer"
          className="text-[clamp(2.2rem,3.8vw,3rem)] leading-tight font-bold tracking-tighter tabular-nums"
        >
          {time(t)}
        </strong>
        <p role="status" className="text-center text-sm text-muted">
          {t.left === 0
            ? "Intervalo completado"
            : t.until
              ? "En marcha · Puedes seguir practicando"
              : t.minutes + " minutos"}
        </p>
      </div>
      <details className="duration-settings" key={t.mode + t.minutes}>
        <summary className="cursor-pointer text-center text-sm font-bold text-secondary underline underline-offset-4">
          Ajustar duración
        </summary>
        <div className="mt-3 grid gap-2">
          <div className="flex gap-1">
            {(t.mode === "study" ? [15, 25, 45, 60] : [5, 10, 15, 20]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={m === t.minutes}
                className="min-h-11 grow rounded-lg bg-background px-2 text-sm font-bold aria-pressed:bg-brand aria-pressed:text-white"
                onClick={() => reset(m)}
              >
                {m === 60 ? "1 h" : m + " min"}
              </button>
            ))}
          </div>
          <form
            className="flex min-w-0 items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              reset(Number(new FormData(e.currentTarget).get("minutes")));
              e.currentTarget.closest("details").open = false;
            }}
          >
            <label className="field min-w-0 grow">
              Minutos
              <input
                name="minutes"
                type="number"
                inputMode="numeric"
                required
                min="1"
                max="1440"
                step="1"
                defaultValue={t.minutes}
              />
            </label>
            <button type="submit" className="btn btn-primary-outline btn-small">
              Aplicar
            </button>
          </form>
          {(t.until || t.left < t.minutes * 60) && (
            <p className="text-xs text-muted">
              Al cambiar la duración, el intervalo vuelve al inicio.
            </p>
          )}
        </div>
      </details>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="btn btn-primary btn-small grow"
          onClick={() => {
            const left = remaining(t) || t.minutes * 60;
            update({ ...t, left, until: t.until ? null : Date.now() + left * 1000 });
          }}
        >
          {t.until ? "Pausar" : t.left && t.left < t.minutes * 60 ? "Reanudar" : "Empezar"}
        </button>
        <button
          className="btn btn-primary-outline btn-small"
          type="button"
          onClick={() => reset(t.minutes)}
          aria-label="Reiniciar temporizador"
        >
          <Icon name="repeat" />
        </button>
      </div>
      {(t.until || (t.left > 0 && t.left < t.minutes * 60)) && (
        <button
          type="button"
          className="min-h-10 text-sm font-bold text-muted underline underline-offset-4"
          onClick={() => update({ ...t, until: null, left: 0 })}
        >
          Finalizar intervalo
        </button>
      )}
    </div>
  );
}
