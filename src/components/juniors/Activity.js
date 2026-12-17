"use client";

import { useState } from "react";
import { palette, wordPath } from "@/lib/learning/juniors";
import { speak } from "./Voice";
import Dinosaur from "./Dinosaur";
import Icon from "../ui/Icon";

function Hunt({ q, answer, input, copy }) {
  const { grid } = q.play;
  const [start, setStart] = useState(null);
  const [path, mark] = useState([]);
  const letters = grid.join("");
  function tap(index) {
    if (start === null || start === index) {
      setStart(index);
      mark([index]);
      if (answer) input("", true);
      return;
    }
    const next = wordPath(grid.length, start, index);
    if (!next.length) {
      setStart(index);
      mark([index]);
      return;
    }
    const word = next.map((i) => letters[i]).join("");
    mark(next);
    input(word, true);
    setStart(null);
  }
  return (
    <div className="grid justify-items-center gap-2">
      <div className="word-hunt" style={{ "--columns": grid.length }}>
        {[...letters].map((letter, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={path.includes(i)}
            aria-label={
              letter + " · " + (Math.floor(i / grid.length) + 1) + " / " + ((i % grid.length) + 1)
            }
            onClick={() => tap(i)}
          >
            {letter}
          </button>
        ))}
      </div>
      <div className="flex min-h-11 items-center gap-4">
        <output className="text-xl font-bold tracking-widest">
          {answer || (start === null ? "" : letters[start])}
        </output>
        <button
          type="button"
          className="exercise-reset"
          onClick={() => {
            mark([]);
            setStart(null);
            input("", true);
          }}
        >
          <Icon name="repeat" size={16} />
          {copy.reset}
        </button>
      </div>
    </div>
  );
}

function Paint({ q, input, answer, painted }) {
  const choice = q.options.find((o) => o.id === answer);
  const [brush, choose] = useState(choice);
  return (
    <div className="grid justify-items-center gap-3">
      <button
        type="button"
        disabled={!brush}
        className="paint-target"
        aria-label={q.prompt}
        onClick={() => input(brush.id, true)}
      >
        <Dinosaur part={q.play.part} painted={painted} colour={palette[choice?.text]} />
        <span aria-hidden="true">{brush && !choice ? "👆" : "🎨"}</span>
      </button>
      <div className="flex flex-wrap justify-center gap-2">
        {q.options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="paint-swatch"
            aria-label={o.text}
            title={o.text}
            lang="en"
            aria-pressed={brush?.id === o.id}
            style={{ background: palette[o.text] }}
            onClick={() => {
              choose(o);
              if (choice && choice.id !== o.id) input("", true);
              speak(o.text, "en-GB");
            }}
          >
            {choice?.id === o.id && <Icon name="check" />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Memory({ q, answer, input, copy, studying, hide, review }) {
  const covered = !studying && !review;
  return (
    <div className="grid justify-items-center gap-5">
      <div className="junior-memory">
        {q.options.map((option, index) => {
          const [symbol, ...rest] = option.text.split(" ");
          const words = rest.join(" ") || symbol;
          return (
            <button
              type="button"
              key={option.id}
              aria-pressed={answer === option.id}
              aria-label={covered ? String(index + 1) : words}
              onClick={() => {
                if (studying) speak(words, "en-GB");
                else input(option.id, true);
              }}
            >
              {covered ? (
                index + 1
              ) : (
                <>
                  {rest.length > 0 && <span aria-hidden="true">{symbol}</span>}
                  <strong lang="en">{words}</strong>
                </>
              )}
            </button>
          );
        })}
      </div>
      {studying && (
        <button type="button" className="btn btn-primary" onClick={hide}>
          {copy.hide}
        </button>
      )}
    </div>
  );
}

export default function Activity({ q, answer, input, copy, painted }) {
  if (q.play.kind === "hunt") return <Hunt {...{ q, answer, input, copy }} />;
  if (q.play.kind === "paint") return <Paint {...{ q, answer, input, painted }} />;
  if (q.type === "speaking")
    return (
      <button
        type="button"
        className="btn btn-primary-outline"
        aria-pressed={!!answer}
        onClick={() => input(answer ? "" : copy.said, true)}
      >
        <Icon name={answer ? "check" : "mic"} />
        {copy.said}
      </button>
    );
  return (
    <div className="junior-choices">
      {q.options.map((o) => {
        const picture = q.play.kind === "picture" && /^\p{Extended_Pictographic}/u.test(o.text);
        const [icon, ...words] = o.text.split(" ");
        return (
          <button
            key={o.id}
            type="button"
            lang="en"
            aria-pressed={answer === o.id}
            onClick={() => {
              input(o.id, true);
              speak(picture ? words.join(" ") : o.text, "en-GB");
            }}
          >
            {picture && <span aria-hidden="true">{icon}</span>}
            {picture ? words.join(" ") : o.text}
            {answer === o.id && <Icon name="circle" size={21} />}
          </button>
        );
      })}
    </div>
  );
}
