"use client";
import { useState } from "react";
import { pairChoices, promptLang } from "@/lib/learning/exercises";
import { Arrange, SortCards, Repair } from "./DragTasks";
import Icon from "../ui/Icon";

function Pairs({ q, answer, input, correction, help }) {
  const [selected, select] = useState(null);
  const choices = pairChoices(q, answer);
  const count = choices.filter((x) => x !== "-").length;
  function pair(side, i) {
    if (!selected || side === selected.side) {
      if (selected?.i === i) select(null);
      else select({ side, i });
      return;
    }
    const left = side === 0 ? i : selected.i;
    const right = String(side === 1 ? i : selected.i);
    const updated = choices.map((r, n) =>
      n === left ? (r === right ? "-" : right) : r === right ? "-" : r,
    );
    input(updated.every((x) => x === "-") ? "" : updated.join(""), false);
    select(null);
  }
  return (
    <>
      {help && <p className="body-small text-muted">{help}</p>}
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {["Español", "Inglés"].map((label, side) => (
          <div key={label} className="grid auto-rows-fr gap-2" role="group" aria-label={label}>
            {(side ? q.right : q.left).map((text, i) => {
              const n = side ? choices.indexOf(String(i)) : i;
              const linked = n >= 0 && choices[n] !== "-";
              const marked = correction?.pairs?.[n];
              const active = selected?.side === side && selected.i === i;
              return (
                <button
                  type="button"
                  key={i}
                  aria-pressed={active}
                  className="match-tile"
                  data-state={
                    active
                      ? "active"
                      : marked
                        ? marked.correct
                          ? "correct"
                          : "wrong"
                        : linked
                          ? "linked"
                          : "free"
                  }
                  onClick={() => pair(side, i)}
                >
                  <span className="match-id">{linked || !side ? n + 1 : "–"}</span>
                  <span lang={side ? "en" : "es"}>{text}</span>
                  {linked && (
                    <span className="sr-only">
                      {" "}
                      · Emparejada con {side ? q.left[n] : q.right[choices[n]]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <span role="status">
          {count} de {q.left.length} parejas
          {selected ? " · Elige en " + (selected.side ? "español" : "inglés") : ""}
        </span>
        {!correction && (
          <button
            type="button"
            className="exercise-reset"
            disabled={!count && !selected}
            onClick={() => {
              select(null);
              input("", false);
            }}
          >
            <Icon name="repeat" size={16} />
            Reiniciar
          </button>
        )}
      </div>
    </>
  );
}
export function Response({
  q,
  answer,
  input,
  correction,
  instruction,
  disabled = false,
  onCheck = undefined,
}) {
  const sentences = instruction?.split(/(?<=[.!?])\s/) || [];
  const help = sentences
    .filter((s) => !q.prompt.startsWith(s))
    .slice(0, 2)
    .join(" ");
  return (
    <fieldset disabled={disabled || !!correction} className="grid min-w-0 gap-3">
      <legend
        className="question-prompt h4 mb-4 max-w-full leading-snug"
        lang={q.replacements ? "es" : promptLang(q)}
      >
        {q.replacements ? "¿Dónde está el error?" : q.prompt}
      </legend>
      {q.type === "pairs" ? (
        <Pairs help={help} q={q} answer={answer} input={input} correction={correction} />
      ) : q.type === "arrange" || q.type === "dialogue" ? (
        <Arrange help={help} q={q} answer={answer} input={input} correction={correction} />
      ) : q.type === "sort" ? (
        <SortCards help={help} q={q} answer={answer} input={input} correction={correction} />
      ) : q.replacements ? (
        <Repair
          help={help}
          q={q}
          answer={answer}
          input={input}
          correction={correction}
          onCheck={onCheck}
        />
      ) : q.options ? (
        q.options.map((o, i) => (
          <label
            key={o.id}
            className="flex min-h-13 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 font-semibold transition hover:border-secondary has-checked:border-secondary has-checked:bg-tint has-checked:text-secondary"
          >
            <input
              type="radio"
              name={q.id}
              value={o.id}
              checked={answer === o.id}
              onChange={() => input(o.id, true)}
            />
            <span className="text-sm text-muted">{String.fromCharCode(65 + i)}.</span>
            <span lang="en">{o.text}</span>
          </label>
        ))
      ) : ["writing", "speaking"].includes(q.type) ? (
        <label className="field">
          {q.type === "writing" ? "Tu texto" : help}
          <textarea
            rows={7}
            lang="en"
            value={answer}
            maxLength={5000}
            onChange={(e) => input(e.target.value, false)}
          />
          <span className="text-muted">
            {answer.trim() ? answer.trim().split(/\s+/).length : 0} palabras
            {q.minimum ? " · Objetivo mínimo " + q.minimum : ""}
          </span>
        </label>
      ) : (
        <label className="field">
          {q.type === "translation"
            ? "Tu traducción al inglés"
            : q.type === "correction"
              ? "Escribe la frase corregida"
              : "Tu respuesta"}
          <input
            value={answer}
            maxLength={250}
            lang="en"
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            onChange={(e) => input(e.target.value, false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && onCheck) onCheck();
            }}
          />
          {q.type === "translation" && !correction && (
            <span className="font-normal text-muted">
              Puedes usar contracciones como <span lang="en">I’m</span> o escribir{" "}
              <span lang="en">I am</span>.
            </span>
          )}
        </label>
      )}
    </fieldset>
  );
}
