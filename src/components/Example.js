"use client";
import { useState } from "react";
import { answered, formats } from "@/lib/learning/exercises";
import { correction } from "@/lib/learning/assessment";
import { Response } from "./learning/Response";
import Feedback from "./learning/Feedback";
import { Action, Tag } from "./ui/Shared";
import Icon from "./ui/Icon";

export default function Example({ type, destination, preview, demos, instructions }) {
  const samples = preview
    ? [preview]
    : type
      ? demos.filter((q) => q.type === type)
      : [demos[2], demos[0], demos[1]];
  const [round, restart] = useState(0);
  const [index, set] = useState(0),
    [answers, save] = useState({}),
    [done, reveal] = useState({});
  const q = samples[index],
    answer = answers[q.id] || "",
    c = done[q.id];
  function check() {
    reveal({ ...done, [q.id]: correction(q, answer) });
  }
  function next() {
    set((index + 1) % samples.length);
  }
  return (
    <div className="panel grid min-w-0 grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tag>{formats[q.type]}</Tag>
        {preview && <Tag tone="gold">Muestra gratuita</Tag>}
        {!type && !preview && (
          <div className="flex gap-1" role="group" aria-label="Ejercicios de muestra">
            {samples.map((item, i) => (
              <button
                key={item.id}
                type="button"
                className="size-11 rounded-lg bg-background text-sm font-bold aria-current:bg-brand aria-current:text-white"
                aria-label={"Ejemplo " + (i + 1)}
                aria-current={i === index ? "step" : undefined}
                onClick={() => set(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
      <Response
        key={q.id + round}
        q={q}
        instruction={instructions[q.type]}
        answer={answer}
        input={(v) => save({ ...answers, [q.id]: v })}
        correction={c}
        onCheck={answered(q, answer) && !c ? check : undefined}
      />
      {c && <Feedback c={c} />}
      {!c ? (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!answered(q, answer)}
          onClick={check}
        >
          Comprobar respuesta
        </button>
      ) : Object.keys(done).length === samples.length ? (
        <Action href={destination || "/practicar"} variant="gold">
          {preview ? "Descubrir Plus" : "Seguir practicando"}
        </Action>
      ) : (
        <button type="button" className="btn btn-tertiary" onClick={next}>
          Siguiente ejemplo <Icon name="arrow" />
        </button>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>Demo · No se guarda el resultado</span>
        <button
          type="button"
          className="exercise-reset"
          onClick={() => {
            restart(round + 1);
            set(0);
            save({});
            reveal({});
          }}
        >
          <Icon name="repeat" size={16} />
          Repetir demo
        </button>
      </div>
    </div>
  );
}
