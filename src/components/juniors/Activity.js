"use client";

import { useState } from "react";
import { palette, wordPath } from "@/lib/learning/juniors";
import { speak } from "./Voice";
import Dinosaur from "./Dinosaur";
import { Illustration } from "./TrailScene";
import { wordChoices } from "@/lib/learning/exercises";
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

const positions = {
  head: [28, 38],
  body: [45, 62],
  feet: [57, 86],
  tail: [87, 68],
  spots: [62, 56],
};

function Paint({ q, input, answer, painted, compact, copy, onMiss }) {
  const choice = q.options.find((o) => o.id === answer);
  const [brush, choose] = useState(choice);
  const [miss, point] = useState("");
  const part = q.play.part;
  const targets = ["head", ["body", "spots"].includes(part) ? part : "feet", "tail"];
  const dino = <Dinosaur part={part} painted={painted} colour={palette[choice?.text]} />;
  return (
    <div className="grid justify-items-center gap-3">
      {compact && !q.hasAudio ? (
        <div className="paint-target">
          {dino}
          {brush &&
            !choice &&
            targets.map((name) => {
              const [x, y] = positions[name];
              return (
                <button
                  type="button"
                  key={name}
                  aria-label={name}
                  lang="en"
                  className="dino-paint-pin"
                  style={{ left: x + "%", top: y + "%" }}
                  onClick={() => {
                    speak(name, "en-GB");
                    if (name !== part) {
                      point(name);
                      onMiss?.();
                      return;
                    }
                    point("");
                    input(brush.id, true);
                  }}
                >
                  {name === miss ? "↻" : "+"}
                </button>
              );
            })}
        </div>
      ) : (
        <button
          type="button"
          disabled={!brush}
          className="paint-target"
          aria-label={q.prompt}
          onClick={() => input(brush.id, true)}
        >
          {dino}
          <span aria-hidden="true">{brush && !choice ? "👆" : "🎨"}</span>
        </button>
      )}
      {miss && !choice && (
        <p className="text-center font-bold" role="status">
          {miss} · {copy.reset}
        </p>
      )}
      <div className={compact ? "dino-palette" : "flex flex-wrap justify-center gap-2"}>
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
            {compact && <span>{o.text}</span>}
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

function FindObject({ q, answer, input }) {
  const selected = q.options.find((o) => o.id === answer);
  return (
    <div className="grid gap-2">
      <Illustration art={q.play.art}>
        {q.play.pins.map(({ x, y, text }, index) => {
          const option = q.options.find((o) => o.text === text);
          return (
            <button
              key={text}
              type="button"
              className="dino-finder"
              lang="en"
              style={{ left: x + "%", top: y + "%" }}
              aria-pressed={selected?.id === option.id}
              aria-label={index + 1 + " · " + text}
              onClick={() => {
                input(option.id, true);
                speak(text, "en-GB");
              }}
            >
              {index + 1}
            </button>
          );
        })}
      </Illustration>
      <output className="min-h-7 text-center text-lg font-bold" lang="en">
        {selected?.text}
      </output>
    </div>
  );
}

function Spell({ q, answer, input, copy }) {
  const used = wordChoices(answer);
  const letters = used.map((id) => q.tiles[id]).join("");
  return (
    <div className="grid gap-4 text-center">
      <output className="dino-spelling" lang="en">
        {letters.padEnd(q.tiles.length, "_")}
      </output>
      <div className="flex flex-wrap justify-center gap-2">
        {q.tiles.map((letter, i) => (
          <button
            key={i}
            type="button"
            className="dino-letter"
            lang="en"
            disabled={used.includes(i)}
            onClick={() => {
              input([...used, i].join(","), true);
              speak(letter, "en-GB");
            }}
          >
            {letter}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-center gap-5">
        <button
          type="button"
          className="dino-letter"
          disabled={!used.length}
          aria-label={copy.reset + " · " + letters.slice(-1)}
          onClick={() => input(used.slice(0, -1).join(","), true)}
        >
          ⌫
        </button>
        <button
          type="button"
          className="exercise-reset"
          disabled={!used.length}
          onClick={() => input("", true)}
        >
          {copy.reset}
        </button>
      </div>
    </div>
  );
}

export default function Activity({ q, answer, input, copy, painted, compact, onMiss }) {
  if (q.play.kind === "spot") return <FindObject {...{ q, answer, input }} />;
  if (q.play.kind === "spell") return <Spell {...{ q, answer, input, copy }} />;
  if (q.play.kind === "compare") {
    const rows = q.play.visual.split("/").map((s) => s.trim().split(/\s+/));
    return (
      <div className="dino-compare">
        {[...q.options]
          .sort((a, b) => Number(a.text) - Number(b.text))
          .map((o, i) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={answer === o.id}
              onClick={() => input(o.id, true)}
            >
              <span>{rows[0][i]}</span>
              <span>{rows[1][i]}</span>
              <b>{o.text}</b>
            </button>
          ))}
      </div>
    );
  }
  if (q.play.kind === "hunt") return <Hunt {...{ q, answer, input, copy }} />;
  if (q.play.kind === "paint")
    return <Paint {...{ q, answer, input, painted, compact, copy, onMiss }} />;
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
        const count = icon.match(/\p{Extended_Pictographic}/gu)?.length;
        const spoken = picture ? words.join(" ") || String(count) : o.text;
        return (
          <button
            key={o.id}
            type="button"
            lang="en"
            aria-pressed={answer === o.id}
            onClick={() => {
              input(o.id, true);
              speak(spoken, "en-GB");
            }}
          >
            {picture && (
              <span aria-hidden={words.length > 0} className={count > 1 ? "dino-count" : ""}>
                {icon}
              </span>
            )}
            {picture ? words.join(" ") : o.text}
            {answer === o.id && <Icon name="circle" size={21} />}
          </button>
        );
      })}
    </div>
  );
}
