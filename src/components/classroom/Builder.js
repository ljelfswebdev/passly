"use client";

import { useLanguage } from "../ui/Language";
import { activityTitle } from "@/lib/classroom/language";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { formats } from "@/lib/learning/exercises";
import { stages } from "@/lib/learning/constants";
import SelectField from "@/components/ui/SelectField";
import RoundPicker, { selectionKey } from "./RoundPicker";
import Icon from "../ui/Icon";

export default function Builder({ room, library, copy: c, skills, preset = [], title = "" }) {
  const { t } = useLanguage();
  const [query, search] = useState("");
  const [kind, chooseKind] = useState("grammar");
  const [level, chooseLevel] = useState("");
  const [skill, chooseSkill] = useState("");
  const [stage, chooseStage] = useState("easy");
  const [format, chooseFormat] = useState("");
  const [selected, select] = useState(preset);
  const [feedback, chooseFeedback] = useState("immediate");
  const [limit, show] = useState(12);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const router = useRouter();
  const grammar = kind === "grammar";
  const activityFormat = stage === "selfTest" ? "" : format;
  const matches = library.filter(
    (item) =>
      item.kind === kind &&
      (!level || item.level === level) &&
      (!grammar && kind === "paper" && skill ? item.skills.includes(skill) : true) &&
      (!grammar || !activityFormat || item.formats.includes(activityFormat)) &&
      activityTitle(item.title, c).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  function change(next) {
    if (next.length > 50) {
      fail(c.limitNotice);
      return;
    }
    fail("");
    select(next);
  }
  function add(item) {
    const keys = new Set(selected.map(selectionKey));
    const tasks = (item.parts || [item]).filter((t) => !keys.has(selectionKey(t)));
    change([...selected, ...tasks]);
  }
  async function publish(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const date = fields.get("deadline");
    wait(true);
    fail("");
    try {
      const result = await request("classes/publish", {
        room,
        title: fields.get("title"),
        retries: fields.has("retries"),
        feedback,
        deadline: date ? new Date(String(date)).getTime() : null,
        tasks: selected.map(({ id, format, stage, round, hash }) => ({
          id,
          format,
          stage,
          round,
          hash,
        })),
      });
      router.push("/profesores/" + room + "?tarea=" + result.id);
    } catch (e) {
      fail(t(e.message));
      wait(false);
    }
  }
  return (
    <form
      className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)] lg:items-start"
      onSubmit={publish}
    >
      <div className="panel grid min-w-0 gap-4">
        <h2 className="h4">{c.choose}</h2>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <SelectField
            label={c.kind}
            value={kind}
            choices={{ grammar: c.grammar, paper: c.paper, mock: c.mock }}
            onChange={(value) => {
              chooseKind(value);
              show(12);
              search("");
            }}
          />
          <SelectField
            label={c.level}
            value={level}
            onChange={chooseLevel}
            choices={{ "": c.all, A2: "A2", B1: "B1", B2: "B2", C1: "C1" }}
          />
          {grammar && (
            <>
              <SelectField
                label={c.difficulty}
                value={stage}
                choices={c.stageNames || stages}
                onChange={chooseStage}
              />
              {stage !== "selfTest" && (
                <SelectField
                  label={c.format}
                  value={format}
                  choices={{ "": c.all, ...(c.formatNames || formats) }}
                  onChange={chooseFormat}
                />
              )}
            </>
          )}
          {kind === "paper" && (
            <SelectField
              label={c.skill}
              value={skill}
              onChange={chooseSkill}
              choices={{ "": c.all, ...skills }}
            />
          )}
          <label className="field sm:col-span-2">
            {c.search}
            <input type="search" value={query} onChange={(e) => search(e.target.value)} />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        {!matches.length && <p>{c.noResults}</p>}
        {matches.slice(0, limit).map((item) =>
          grammar ? (
            <RoundPicker
              key={item.id}
              item={item}
              room={room}
              stage={stage}
              filter={activityFormat}
              copy={c}
              selected={selected}
              change={change}
            />
          ) : (
            <div
              key={item.id}
              data-level={item.level}
              className="flex flex-wrap items-center gap-3 border-t border-line pt-3"
            >
              <span className="exam-go text-sm font-bold">{item.level}</span>
              <strong className="min-w-0 flex-1 basis-36 wrap-anywhere">
                {activityTitle(item.title, c)}
              </strong>
              <button
                type="button"
                className="btn btn-primary-outline btn-small"
                disabled={(item.parts || [item]).every((part) =>
                  selected.some((t) => t.id === part.id),
                )}
                onClick={() => add(item)}
              >
                <Icon name="plus" size={16} />
                {c.add}
              </button>
            </div>
          ),
        )}
        {matches.length > limit && (
          <button type="button" className="text-link" onClick={() => show(limit + 20)}>
            {c.more} ({matches.length - limit})
          </button>
        )}
      </div>
      <aside className="panel grid min-w-0 gap-4 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
        <label className="field">
          {c.assignmentName}
          <input required name="title" defaultValue={title} maxLength={80} />
        </label>
        <div className="grid gap-3 rounded-xl bg-tint p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong aria-live="polite">
              {c.chosen} · {selected.length}/50
            </strong>
            {selected.length > 0 && (
              <button type="button" className="text-link text-sm" onClick={() => change([])}>
                {c.clearSelection}
              </button>
            )}
          </div>
          <div className="grid max-h-52 gap-2 overflow-y-auto">
            {selected.map((task, index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-2 border-t border-line pt-2 text-sm"
              >
                <span>
                  {index + 1}. {activityTitle(task.title, c)}
                </span>
                <button
                  type="button"
                  aria-label={c.remove + " " + activityTitle(task.title, c)}
                  className="p-2"
                  onClick={() => change(selected.filter((_, i) => i !== index))}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
          <p className="text-sm" aria-live="polite">
            {selected.reduce((sum, item) => sum + item.count, 0)} {c.questions}
          </p>
        </div>
        <SelectField
          label={c.feedback}
          value={feedback}
          onChange={chooseFeedback}
          choices={{ immediate: c.immediate, manual: c.manual, after: c.after }}
        />
        <label className="field">
          {c.deadline}
          <input name="deadline" type="datetime-local" required={feedback === "after"} />
        </label>
        <p className="text-sm text-muted">{c.deadlineHelp}</p>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="retries" />
          {c.retry}
        </label>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={!selected.length || busy}>
          {c.publish}
          <Icon name="arrow" />
        </button>
      </aside>
    </form>
  );
}
