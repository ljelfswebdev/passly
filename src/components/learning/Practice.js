"use client";
import { juniorLevels } from "@/lib/learning/juniors";
import StudyLink from "./StudyLink";
import Link from "@/components/SiteLink";
import { useRef, useState, useEffect } from "react";
import { filterTopics, normalizeQuery } from "@/lib/learning/topic-filter";
import { formats, instructionSummary } from "@/lib/learning/exercises";
import { stages } from "@/lib/learning/constants";
import { Action } from "../ui/Shared";
import Icon from "../ui/Icon";
import { Begin } from "./Controls";
const icons = {
  translation: "translate",
  pairs: "pairs",
  arrange: "tiles",
  correction: "pencil",
  dialogue: "list",
  sort: "layers",
  gap: "paper",
  single: "circle",
};
function PracticeCheck({ checked, onChange, children, filter = false }) {
  return (
    <label className={"practice-check" + (filter ? " plan-check" : "")}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-controls={filter ? "practice-topics" : undefined}
      />
      <span className="check-mark">
        <Icon name="check" size={16} />
      </span>
      {children}
    </label>
  );
}
export function TopicPicker({
  more,
  route,
  topics,
  initial,
  plan,
  initialQuery = "",
  comingSoon,
  initialOnly = false,
}) {
  const plus = plan !== "free";
  const [limit, setLimit] = useState(24);
  const [query, search] = useState(initialQuery),
    [only, filter] = useState(initialOnly),
    [end, setEnd] = useState(false);
  const text = normalizeQuery(query);
  const [shown, show] = useState({ text, only });
  const changing = shown.text !== text || shown.only !== only;
  const items = filterTopics(topics, shown, plus);
  useEffect(() => {
    if (!changing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Keep outgoing cards mounted until their exit finishes. New keystrokes
    // cancel the old switch so only the most recent results can appear.
    const id = setTimeout(
      () => {
        setLimit(24);
        show({ text, only });
        const url = new URL(window.location.href);
        if (text) url.searchParams.set("q", query.trim());
        else url.searchParams.delete("q");
        if (only) url.searchParams.set("plan", "1");
        else url.searchParams.delete("plan");
        window.history.replaceState(null, "", url);
      },
      reduced ? 0 : 150,
    );
    return () => clearTimeout(id);
  }, [changing, text, query, only]);
  const searchInput = useRef(null);
  function clearFilters() {
    search("");
    filter(false);
    searchInput.current?.focus({ preventScroll: true });
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full sm:min-w-52 sm:max-w-md sm:flex-1">
          <span className="sr-only">Buscar tema</span>
          <Icon name="search" className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input
            className="min-h-12 w-full rounded-xl border border-line bg-surface pr-4 pl-12"
            ref={searchInput}
            type="search"
            aria-controls="practice-topics"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Buscar en español o inglés…"
          />
        </label>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm font-bold sm:w-auto sm:gap-4">
          <span className="text-muted tabular-nums" role="status" aria-atomic="true">
            {items.length}
            {items.length !== topics.length && " de " + topics.length} temas
          </span>
          <PracticeCheck filter checked={only} onChange={filter}>
            {plan === "juniors" ? "Solo temas Juniors" : plus ? "Solo temas Plus" : "Solo mi plan"}
            {!plus && (
              <span className="plan-name" aria-hidden="true">
                Gratis
              </span>
            )}
          </PracticeCheck>
        </div>
      </div>
      <div
        id="practice-topics"
        className="topic-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-busy={changing}
        inert={changing}
      >
        {(more ? items.slice(0, limit) : items).map((t, index) => (
          <StudyLink
            comingSoon={t.locked && comingSoon}
            href={
              "/practicar/" +
              t.slug +
              "?" +
              new URLSearchParams({
                ...(initial ? { tipo: initial } : {}),
                ...(route ? { ruta: route } : {}),
              })
            }
            key={t.id}
            data-level={t.level === "Bases" ? "A2" : t.level}
            style={{ animationDelay: changing ? "0ms" : Math.min(3, index) * 24 + "ms" }}
            className="panel group grid gap-4 p-5 transition hover:-translate-y-1 hover:border-secondary hover:shadow-lift"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="level-icon inline-flex items-center gap-1 rounded-lg px-3 py-1 text-sm font-bold">
                {t.locked && <Icon name="lock" size={13} />}
                {t.access === "plus"
                  ? Object.hasOwn(juniorLevels, t.level)
                    ? "Juniors"
                    : "Plus"
                  : "Gratis"}{" "}
                · {t.level}
              </span>
              <Icon
                name={t.locked ? "lock" : "arrow"}
                className={
                  t.locked
                    ? "text-muted"
                    : "text-secondary transition-transform group-hover:translate-x-1"
                }
              />
            </div>
            <div>
              <h2 className="h4" lang="en">
                {t.title.en}
              </h2>
              <p className="mt-1 text-muted">{t.title.es}</p>
            </div>
            <span
              aria-hidden={t.locked && comingSoon ? true : undefined}
              className="self-end border-t border-line pt-3 text-sm font-bold text-secondary"
            >
              {t.locked
                ? "Probar una muestra"
                : t.done
                  ? t.done + " de " + t.formats + " tipos practicados"
                  : t.formats
                    ? t.formats + " tipos de ejercicio"
                    : "Elegir ejercicio"}
            </span>
          </StudyLink>
        ))}
        {more && items.length > limit && (
          <button
            type="button"
            aria-controls="practice-topics"
            className="btn btn-primary-outline col-span-full justify-self-center"
            onClick={() => setLimit(limit + 24)}
          >
            {more} ({items.length - limit})
          </button>
        )}
        {!items.length && (
          <div className="panel col-span-full grid justify-items-center gap-3 text-center">
            <Icon name="search" size={28} className="text-secondary" />
            <p className="font-bold">No hay temas con estos filtros.</p>
            <button className="text-link" onClick={clearFilters}>
              Quitar filtros
            </button>
          </div>
        )}
      </div>
      <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="h5">Repasa varios temas</h2>
          <PracticeCheck checked={end} onChange={setEnd}>
            Ver las soluciones solo al terminar
          </PracticeCheck>
        </div>
        <div className="flex flex-wrap gap-3">
          {["quick", "mixed"].map((mode) => (
            <Begin small key={mode} data={{ mode, route, feedback: end ? "end" : "immediate" }}>
              {mode === "quick" ? "Repaso rápido · 7" : "Práctica mixta · 10"}
            </Begin>
          ))}
        </div>
      </div>
    </>
  );
}
export default function Practice({ route, topic, matrix, initial, level, instructions }) {
  const first = Object.hasOwn(matrix, initial) ? initial : Object.keys(matrix)[0];
  const [kind, pick] = useState(first);
  const [stage, choose] = useState(
    Object.hasOwn(matrix[first], level) ? level : Object.keys(matrix[first])[0],
  );
  const [end, setEnd] = useState(false);
  const panel = useRef(null);
  const info = matrix[kind][stage];
  function change(type, desired) {
    const next = Object.hasOwn(matrix[type], desired) ? desired : Object.keys(matrix[type])[0];
    pick(type);
    choose(next);
    window.history.replaceState(
      null,
      "",
      "?tipo=" + type + "&nivel=" + next + (route ? "&ruta=" + route : ""),
    );
  }
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_350px]">
      <div>
        <h2 className="h4 mb-4">Elige un ejercicio</h2>
        <div
          className="grid grid-cols-1 gap-2 min-[550px]:grid-cols-2 sm:gap-3"
          role="group"
          aria-label="Tipo de ejercicio"
        >
          {Object.keys(matrix).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === kind}
              className="panel group flex items-center gap-3 p-3 text-left transition hover:border-secondary aria-pressed:border-secondary aria-pressed:bg-tint aria-pressed:ring-1 aria-pressed:ring-secondary md:p-4"
              onClick={() => {
                change(id, stage);
                if (window.matchMedia("(max-width:63.99rem)").matches) {
                  panel.current.focus({ preventScroll: true });
                  panel.current.scrollIntoView({ block: "start" });
                }
              }}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-secondary group-aria-pressed:bg-brand group-aria-pressed:text-white">
                <Icon name={icons[id]} size={22} />
              </span>
              <span className="grid flex-1 gap-1">
                <strong>{formats[id]}</strong>
                <span className="text-sm leading-snug text-muted">
                  {instructionSummary(instructions[id])}
                </span>
              </span>
              {kind === id && <Icon name="circle" size={17} className="text-secondary" />}
            </button>
          ))}
        </div>
      </div>
      <div
        className="practice-session grid scroll-mt-4 gap-4 rounded-panel bg-navy p-5 text-white lg:sticky lg:mt-11 xl:p-6"
        ref={panel}
        tabIndex={-1}
      >
        <div aria-live="polite">
          <span className="text-xs font-bold tracking-widest text-tertiary uppercase">
            Tu sesión
          </span>
          <h2 className="h4 mt-1">{formats[kind]}</h2>
        </div>
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-2 font-bold">Elige la dificultad</legend>
          {Object.keys(matrix[kind]).map((s) => (
            <label
              key={s}
              className="grid min-h-12 cursor-pointer place-items-center rounded-lg border border-white/40 text-sm font-bold has-checked:border-tertiary has-checked:bg-tertiary has-checked:text-night has-focus-visible:outline-2 has-focus-visible:outline-white"
            >
              <input
                type="radio"
                name="difficulty"
                value={s}
                className="sr-only"
                checked={stage === s}
                onChange={() => change(kind, s)}
              />
              {stages[s]}
            </label>
          ))}
        </fieldset>
        <p className="text-sm text-cloud" aria-live="polite">
          {info.amount} ·{" "}
          {info.last
            ? "Último " + info.last
            : stage === "easy" && !end
              ? "Con pistas"
              : "Sin pistas"}
        </p>
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-bold">¿Cuándo quieres la corrección?</legend>
          {["Al responder", "Al terminar"].map((label, i) => (
            <label
              key={label}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/25 p-3 text-sm font-bold has-checked:border-tertiary has-checked:bg-white/10"
            >
              <input
                type="radio"
                name="feedback"
                checked={end === !!i}
                onChange={() => setEnd(!!i)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <Begin
          gold
          key={kind + ":" + stage + ":" + String(end)}
          data={{
            mode: "focus",
            topic,
            stage,
            format: kind,
            replay: info.replay,
            feedback: end ? "end" : "immediate",
          }}
        >
          {info.replay
            ? "Repasar una serie anterior"
            : info.draft
              ? "Otra serie nueva"
              : "Empezar sesión"}
        </Begin>
        {info.draft && (
          <Action href={"/intentos/" + info.draft} variant="light" size="small">
            Continuar sesión guardada
          </Action>
        )}
        <Link
          className="text-center text-sm font-bold underline underline-offset-4"
          href={"/como-practicar?tipo=" + kind + "&tema=" + topic + "&nivel=" + stage}
        >
          Ver un ejemplo
        </Link>
      </div>
    </div>
  );
}
