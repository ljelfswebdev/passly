"use client";

import { juniorLevels } from "@/lib/learning/juniors";
import { useLanguage } from "../ui/Language";
import { activityTitle } from "@/lib/classroom/language";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { lessonSearch, teachingFormats } from "@/lib/classroom/planning";
import { stages } from "@/lib/learning/constants";
import SelectField from "@/components/ui/SelectField";
import RoundPicker, { selectionKey } from "./RoundPicker";
import Icon from "../ui/Icon";

export default function Builder({
  room,
  library,
  mysteries,
  challenges,
  students = [],
  initialAudience,
  copy: c,
  skills,
  preset = [],
  title = "",
}) {
  const { t } = useLanguage();
  const [query, search] = useState("");
  const [kind, chooseKind] = useState("grammar");
  const [level, chooseLevel] = useState(
    () => preset[0]?.level || library.find((item) => item.id === preset[0]?.id)?.level || "",
  );
  const [customName, setName] = useState(title || null);
  const [skill, chooseSkill] = useState("");
  const [stage, chooseStage] = useState("easy");
  const [format, chooseFormat] = useState("");
  const [selected, select] = useState(preset);
  const firstTask = selected[0];
  const name =
    customName ??
    (firstTask ? activityTitle(firstTask.shortTitle || firstTask.title, c).slice(0, 80) : "");
  const [feedback, chooseFeedback] = useState("immediate");
  const [limit, show] = useState(12);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const router = useRouter();
  const [audience, setAudience] = useState(initialAudience ? "group" : "everyone");
  const [members, chooseMembers] = useState(() =>
    students.filter((s) => initialAudience?.includes(s.id)).map((s) => s.id),
  );
  const translate = (key) => challenges?.[key + (c.lang === "en" ? "En" : "")];
  const grammar = kind === "grammar";
  const mystery = kind === "mystery";
  const includesMystery = selected.some((task) => task.kind === "mystery");
  const activityFormat = stage === "selfTest" ? "" : format;
  const availableTypes = (item) => item.byStage?.[stage] || item.formats;
  const types = new Set(
    library
      .filter((item) => item.kind === "grammar" && (!level || item.level === level))
      .flatMap(availableTypes),
  );
  const formatChoices = Object.fromEntries(
    Object.entries(teachingFormats(c)).filter(([id]) => types.has(id)),
  );
  const guidance = { Starters: c.starterGuide, Movers: c.moverGuide, Flyers: c.flyerGuide }[level];
  const games = guidance
    ? library.filter(
        (item) => item.level === level && item.kind === "paper" && !item.mock && !item.training,
      )
    : [];
  const oral = [
    games.find((item) => item.hasAudio && item.activity === "picture"),
    games.find((item) => item.activity === "paint"),
    games.find((item) => item.component === 2),
  ].filter(Boolean);
  const selectedLevels = new Set(
    selected
      .map((task) => task.level || library.find((item) => item.id === task.id)?.level)
      .filter(Boolean),
  );
  const minutes = selected.reduce((sum, task) => {
    const source = library.find((item) => item.id === task.id);
    if (!source?.minutes) return null;
    if (sum === null) return null;
    return (
      sum +
      (source.kind === "grammar" ? Math.ceil((source.minutes * task.count) / 10) : source.minutes)
    );
  }, 0);
  const searchMatches = lessonSearch(query);
  const matches = library.filter(
    (item) =>
      item.kind === kind &&
      (!level || item.level === level) &&
      (!grammar && kind === "paper" && skill ? item.skills.includes(skill) : true) &&
      (!grammar || !activityFormat || availableTypes(item).includes(activityFormat)) &&
      searchMatches(
        activityTitle(item.title, c),
        item.searchTerms,
        item.title,
        item.mock,
        item.level,
      ),
  );
  function change(next) {
    if (next.length > 50) {
      fail(c.limitNotice);
      return;
    }
    fail("");
    select(next);
  }
  function move(index, step) {
    const next = [...selected];
    const [task] = next.splice(index, 1);
    next.splice(index + step, 0, task);
    change(next);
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
        ...(audience === "group" && { audience: members }),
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
            label={c.level}
            value={level}
            onChange={(value) => {
              chooseLevel(value);
              chooseFormat("");
              chooseSkill("");
              search("");
              show(12);
            }}
            choices={{
              "": c.all,
              ...(kind !== "challenge" && juniorLevels),
              ...(!mystery && { A2: "A2", B1: "B1", B2: "B2", C1: "C1" }),
            }}
          />
          <SelectField
            label={c.kind}
            value={kind}
            choices={{
              grammar: c.grammar,
              paper: c.paper,
              mock: c.mock,
              ...(mysteries && { mystery: mysteries.label }),
              ...(challenges && { challenge: translate("teacher") }),
            }}
            onChange={(value) => {
              chooseKind(value);
              if (value === "challenge" && Object.hasOwn(juniorLevels, level)) chooseLevel("");
              if (value === "mystery" && !Object.hasOwn(juniorLevels, level)) chooseLevel("");
              show(12);
              search("");
            }}
          />
          {grammar && (
            <>
              <SelectField
                label={c.difficulty}
                value={stage}
                choices={c.stageNames || stages}
                onChange={(value) => {
                  chooseStage(value);
                  chooseFormat("");
                  show(12);
                }}
              />
              {stage !== "selfTest" && (
                <SelectField
                  label={c.format}
                  value={format}
                  choices={{ "": c.all, ...formatChoices }}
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
        {kind === "challenge" && (
          <p className="rounded-xl bg-tint p-4 text-sm">{translate("teacherHelp")}</p>
        )}
        {mystery && <p className="rounded-xl bg-tint p-4 text-sm">{mysteries.help}</p>}
        {!mystery && guidance && (
          <div className="grid gap-3 rounded-xl bg-tint p-4">
            <strong>{juniorLevels[level]}</strong>
            <p className="text-sm">{guidance}</p>
            {oral.length === 3 && (
              <details className="grid gap-2">
                <summary className="cursor-pointer font-bold text-secondary">{c.oralPack}</summary>
                <ol className="my-3 list-decimal pl-5 text-sm">
                  {oral.map((item) => (
                    <li key={item.id}>
                      {activityTitle(item.title, c)} · {item.count} {c.questions}
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  disabled={oral.every((item) => selected.some((t) => item.id === t.id))}
                  onClick={() => add({ parts: oral })}
                >
                  {c.add} · {oral.reduce((sum, item) => sum + item.count, 0)} {c.questions}
                </button>
              </details>
            )}
          </div>
        )}
        {matches.length > 0 && (
          <p className="text-sm text-muted">
            {c.choose} ({matches.length}){!mystery && " · " + c.menuHelp}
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
              <span className="shrink-0 rounded-full bg-tint px-3 py-1 text-sm font-bold text-secondary">
                {item.level}
              </span>
              <strong className="min-w-0 flex-1 basis-36 wrap-anywhere">
                {activityTitle(item.title, c)}
                <small className="block text-sm font-medium text-muted">
                  {item.count} {c.questions}
                  {item.minutes ? " · " + item.minutes + " min" : null}
                </small>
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
          <input
            required
            name="title"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </label>
        {c.accessNote && <p className="text-sm text-muted">{c.accessNote}</p>}
        {selectedLevels.size > 1 && c.changeLevel && (
          <p className="rounded-lg bg-tint p-3 font-bold" role="status">
            {c.changeLevel} · {[...selectedLevels].join(", ")}
          </p>
        )}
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
                <span className="min-w-0 wrap-anywhere">
                  {index + 1}. {activityTitle(task.title, c)}
                </span>
                {selected.length > 1 && c.moveUp && (
                  <div className="ml-auto flex shrink-0">
                    {[-1, 1].map((step) => (
                      <button
                        key={step}
                        type="button"
                        className="grid size-10 place-items-center rounded-lg hover:bg-surface disabled:opacity-30"
                        aria-label={(step === -1 ? c.moveUp : c.moveDown) + " " + (index + 1)}
                        disabled={index + step < 0 || index + step >= selected.length}
                        onClick={() => move(index, step)}
                      >
                        <Icon name="down" className={step === -1 ? "rotate-180" : ""} size={17} />
                      </button>
                    ))}
                  </div>
                )}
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
            {minutes ? " · ≈ " + minutes + " min" : null}
          </p>
        </div>
        {challenges && students.length > 0 && (
          <>
            <SelectField
              label={translate("audience")}
              value={audience}
              onChange={setAudience}
              choices={{ everyone: translate("everyone"), group: translate("group") }}
            />
            {audience === "group" && (
              <fieldset className="grid">
                <legend>
                  {translate("group")} · {members.length}/{students.length}
                </legend>
                {students.map(({ id, name }) => (
                  <label className="flex min-h-11 items-center gap-2" key={id}>
                    <input
                      type="checkbox"
                      checked={members.includes(id)}
                      onChange={(event) =>
                        chooseMembers(
                          event.target.checked ? [...members, id] : members.filter((m) => m !== id),
                        )
                      }
                    />
                    {name}
                  </label>
                ))}
              </fieldset>
            )}
          </>
        )}
        {includesMystery && <p className="text-sm text-muted">{mysteries.help}</p>}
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
        <button
          className="btn btn-primary"
          disabled={!selected.length || busy || (audience === "group" && !members.length)}
        >
          {c.publish}
          <Icon name="arrow" />
        </button>
      </aside>
    </form>
  );
}
