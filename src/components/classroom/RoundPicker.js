"use client";

import { useLanguage } from "../ui/Language";
import { useState } from "react";
import { request } from "@/lib/client";
import { teachingFormats, lessonSequence } from "@/lib/classroom/planning";
import { stages } from "@/lib/learning/constants";
import Icon from "../ui/Icon";

export function selectionKey(task) {
  return [task.id, task.stage, task.format, task.round].join("/");
}

export default function RoundPicker({ item, room, stage, filter, copy: c, selected, change }) {
  const { t } = useLanguage();
  const names = teachingFormats(c);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    if (open || data) {
      setOpen(!open);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setData(await request("classes/options", { room, id: item.id }));
      setOpen(true);
    } catch (e) {
      setError(t(e.message));
    } finally {
      setLoading(false);
    }
  }
  const rows = (data?.options[stage] || []).filter((row) => !filter || row.format === filter);
  const groups = rows.map(({ format, counts, example, previews }) => {
    const label = names[format] || c.mixed;
    const rounds = counts.map((count, round) => ({
      id: item.id,
      level: item.level,
      shortTitle: item.shortTitle,
      examples: previews?.[round],
      hash: data.hash,
      stage,
      format,
      count,
      round,
      title: [
        item.shortTitle || item.title,
        (c.stageNames || stages)[stage],
        names[format] || c.mixed,
        counts.length > 1 ? (c.sourceSeries || c.series) + " " + (round + 1) : "",
      ]
        .filter(Boolean)
        .join(" · "),
    }));
    return { label, format, rounds, example };
  });
  const sameLevel = (t) => t.id === item.id && t.stage === stage;
  const existing = selected.filter(sameLevel);
  const keys = new Set(existing.map(selectionKey));
  const chosen = (t) => keys.has(selectionKey(t));
  function pick(list) {
    const remove = list.every(chosen);
    const keep = selected.filter((t) => {
      if (!sameLevel(t)) return true;
      if (remove) return !list.some((row) => selectionKey(t) === selectionKey(row));
      // A mixed lesson and its individual formats may use the same questions.
      return Boolean(t.format) === Boolean(list[0].format);
    });
    change(remove ? keep : [...keep, ...list.filter((t) => !chosen(t))]);
  }
  const all = groups.filter((g) => g.format).flatMap((g) => g.rounds);
  const plan = lessonSequence(groups, stage);
  const total = all.reduce((sum, t) => sum + t.count, 0);
  return (
    <div className="grid min-w-0 gap-3 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="shrink-0 rounded-full bg-tint px-3 py-1 text-sm font-bold text-secondary">
          {item.level}
        </span>
        <strong className="min-w-0 flex-1 basis-36 wrap-anywhere">{item.title}</strong>
        <button
          type="button"
          className="btn btn-primary-outline btn-small"
          aria-expanded={open}
          disabled={loading}
          onClick={toggle}
        >
          {loading ? "…" : c.configure || c.format}
          {existing.length > 0 && <span>({existing.length})</span>}
          <Icon name="down" size={17} />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      {open && (
        <div className="grid min-w-0 gap-4 rounded-xl bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{(c.stageNames || stages)[stage]}</strong>
            {all.length > 0 && !filter && (
              <button type="button" className="btn btn-primary btn-small" onClick={() => pick(all)}>
                {all.every(chosen) ? c.remove : c.fullStage} · {total} {c.questions}
              </button>
            )}
          </div>
          {plan.length > 0 && c.sequence && (
            <div className="grid gap-2 rounded-xl bg-tint p-3">
              <strong>{plan.map((row) => names[row.format]).join(" → ")}</strong>
              <button
                type="button"
                className="btn btn-primary btn-small justify-self-start"
                onClick={() => pick(plan)}
              >
                {plan.every(chosen) ? c.remove : c.sequence} ·{" "}
                {plan.reduce((n, row) => n + row.count, 0)} {c.questions}
              </button>
            </div>
          )}
          <p className="text-sm text-muted">{c.selectionHelp}</p>
          {groups.map(({ label, format, example, rounds }) => (
            <div key={format} className="grid min-w-0 gap-2 border-t border-line pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{label}</strong>
                {rounds.length > 1 && (
                  <button type="button" className="text-link text-sm" onClick={() => pick(rounds)}>
                    {rounds.every(chosen) ? c.remove : c.fullFormat} ({rounds.length})
                  </button>
                )}
              </div>
              <p className="text-sm text-muted wrap-anywhere">
                <span className="font-semibold">{c.previewPrompt} · </span>
                {example}
              </p>
              {rounds.some((row) => row.examples?.length) && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-bold text-secondary">
                    {c.previewPrompt} · {c.series}
                  </summary>
                  {rounds.map((row) => (
                    <div className="mt-2" key={row.round}>
                      <strong>
                        {c.series} {row.round + 1}
                      </strong>
                      <ol className="list-decimal pl-5">
                        {row.examples?.map((text, index) => (
                          <li key={index}>{text}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </details>
              )}
              <div role="group" aria-label={label} className="flex flex-wrap gap-2">
                {rounds.map((t) => (
                  <button
                    key={t.round}
                    type="button"
                    aria-pressed={chosen(t)}
                    onClick={() => pick([t])}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-bold hover:border-secondary aria-pressed:bg-brand aria-pressed:text-white"
                  >
                    <Icon name={chosen(t) ? "check" : "plus"} size={16} />
                    {c.series} {t.round + 1} · {t.count}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
