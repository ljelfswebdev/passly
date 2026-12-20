"use client";
import { useState, useEffect } from "react";
import { Response } from "./Response";

function Talk({ copy, off, first, confirm }) {
  const [phase, setPhase] = useState("");
  const [seconds, show] = useState(0);
  const [end, setEnd] = useState(0);
  function begin(next, length) {
    setEnd(Date.now() + length * 1000);
    setPhase(next);
    show(length);
  }
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => show(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearTimeout(timer);
  }, [seconds, end]);
  const speaking = phase === "talk";
  return (
    <div className="grid gap-3">
      <p>{copy.private}</p>
      <div className="flex flex-wrap items-center gap-3">
        {phase && (
          <strong role="timer" className="quest-clock">
            {seconds ? seconds + " s" : speaking ? "✓" : copy.ready}
          </strong>
        )}
        {!speaking && (
          <button
            type="button"
            className="btn btn-primary-outline"
            disabled={off}
            onClick={() => begin("prepare", 20)}
          >
            {copy.prepare} · 20 s
          </button>
        )}
        {!speaking ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={off}
            onClick={() => begin("talk", 60)}
          >
            {first ? copy.againTalk : copy.startTalk} · 60 s
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={off}
            onClick={() => {
              begin("", 0);
              confirm();
            }}
          >
            {copy.stopTalk}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Workshop({ q, answer, input, off, first, save, copy, instruction }) {
  const speak = q.type === "speaking";
  const criteria = q.checklist?.length ? q.checklist : [copy.clarity, copy.evidence, copy.tone];
  return (
    <div className="grid min-w-0 gap-4">
      <h2 className="h4 whitespace-pre-line" lang="en">
        {q.prompt}
      </h2>
      {first && (
        <div className="quest-note grid gap-2">
          <strong>{copy.first}</strong>
          <p className="whitespace-pre-wrap wrap-anywhere" lang="en">
            {first}
          </p>
          <strong>{copy.extra}</strong>
          <p lang={q.twist ? "en" : "es"}>{q.twist || copy.tryRule}</p>
          <p className="text-sm">{copy.keep}</p>
        </div>
      )}
      {speak && (
        <Talk
          {...{ copy, first, off }}
          confirm={() => {
            if (!answer.trim()) input(copy.spoken, false);
          }}
        />
      )}
      {first && (
        <fieldset className="grid gap-1">
          <legend className="font-bold">{copy.criteria}</legend>
          {criteria.map((line, i) => (
            <label className="flex min-h-11 items-center gap-3" key={i}>
              <input type="checkbox" />
              {line}
            </label>
          ))}
        </fieldset>
      )}
      <Response
        q={{ ...q, prompt: first ? copy.revise : copy.first }}
        {...{ answer, input, instruction }}
        disabled={off}
      />
      {!first && (
        <button
          className="btn btn-primary justify-self-start"
          disabled={off || !answer.trim()}
          onClick={() => save({ saveDraft: true })}
        >
          {copy.saveFirst}
        </button>
      )}
    </div>
  );
}
