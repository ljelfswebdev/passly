"use client";

import { useState, useEffect, useRef } from "react";
import { Response } from "../learning/Response";
import Listening from "../learning/Listening";
import { answered } from "@/lib/learning/exercises";
import { paintedParts, worldNumber } from "@/lib/learning/adventures";
import Dinosaur from "./Dinosaur";
import Voice from "./Voice";
import { Illustration, Landscape } from "./TrailScene";
import { ClueBook, RevealClue } from "./Clues";

function Example({ story, copy, juniors, onHint }) {
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) onHint();
      }}
    >
      <summary>{copy.example}</summary>
      <div className="grid gap-2 p-3">
        <p lang="en">{story.example}</p>
        <Voice copy={juniors} english text={story.example} />
      </div>
    </details>
  );
}

function Model({ correction, copy, juniors, spoken }) {
  const [retry, again] = useState(false);
  return (
    <div className="dino-feedback">
      <strong>{copy.model}</strong>
      <p lang="en">{correction.answer}</p>
      <Voice copy={juniors} english text={correction.answer} />
      <p>{correction.feedback.es}</p>
      {correction.checklist?.map((line, i) => (
        <label key={i} className="flex items-center gap-3">
          <input type="checkbox" />
          {line}
        </label>
      ))}
      {spoken && (
        <button
          type="button"
          className="btn btn-primary-outline"
          aria-pressed={retry}
          onClick={() => again(!retry)}
        >
          {retry ? "✓ " + juniors.said : copy.retry}
        </button>
      )}
    </div>
  );
}

function StoryPictures({ frames }) {
  const [selected, choose] = useState(0);
  return (
    <div className="grid gap-2">
      <Illustration art={frames[selected]} />
      <div className="dino-strip">
        {frames.map((frame, i) => (
          <button
            key={frame.scene}
            type="button"
            aria-pressed={selected === i}
            onClick={() => choose(i)}
          >
            <Illustration art={frame}>
              <span>{i + 1}</span>
            </Illustration>
          </button>
        ))}
      </div>
    </div>
  );
}

function Scene({ round, index, won, painted }) {
  const position = (index + Number(won)) / round.questions.length;
  return (
    <Landscape route={round.route} className="dino-scene">
      <div className="dino-walker" style={{ left: position * 67 + 1 + "%" }}>
        <Dinosaur painted={painted} variant={worldNumber(round.route)} />
      </div>
      <span aria-hidden="true" className="dino-goal">
        {round.story?.prize || "⭐"}
      </span>
    </Landscape>
  );
}

export default function GameRound({
  a,
  index,
  answer,
  input,
  save,
  check,
  advance,
  leave,
  heading,
  off,
  status,
  instructions,
  juniors,
  copy,
}) {
  const feedback = useRef(null);
  const q = a.questions[index];
  const id = q.id;
  const c = a.corrections[id];
  const last = index === a.questions.length - 1;
  const mystery = a.mode === "mystery";
  const spoken = q.type === "speaking";
  const open = spoken || q.type === "writing";
  const fixed = a.fixed[id] === true;
  const fixing = c?.correct === false && !fixed;
  const [second, change] = useState("");
  const [revealed, reveal] = useState(false);
  const painted = paintedParts(a.questions, { ...a.answers, ...a.repairs });
  const value = fixing ? second : fixed ? a.repairs[id] : answer;
  const ready = answered(q, value);
  const won = !!c && !fixing;
  const helped = !!a.hints[id];
  const paintInstructions = q.play.kind === "paint" && !q.hasAudio;
  const solution = c?.feedback.en || c?.answer;
  // Count-only choices use pictures. Repeat the full English instruction
  // instead of sending an empty phrase to speech synthesis.
  const responseVoice = /[\p{L}\p{N}]/u.test(solution || "") ? solution : q.prompt;
  const showModel = fixing && (revealed || a.fixed[id] === false);
  useEffect(() => {
    feedback.current?.scrollIntoView({ block: "nearest" });
  }, [fixing, won, showModel]);
  const rows = q.prompt.match(/^\d+ · (.+?) \/ (.+?) · (.+)$/u);
  const prompt = rows ? rows[3] : q.prompt;
  const help = () => {
    if (!c && !helped && !off) save({ hint: true });
  };
  const verify = async () => {
    if (!ready || off) return;
    if (!fixing) return check();
    if (await save({ repair: second })) change("");
  };
  return (
    <div className={"dino-round" + (a.team ? " dino-team" : "")}>
      <div className="dino-toolbar">
        <button type="button" disabled={off} className="text-link" onClick={leave}>
          ← {copy.exit}
        </button>
        <span role="status">{status}</span>
        <b ref={heading} tabIndex={-1}>
          {index + 1} / {a.questions.length}
        </b>
      </div>
      <div className="dino-steps" aria-hidden="true">
        {a.questions.map((item, i) => (
          <span
            key={item.id}
            data-state={i === index && !won ? "here" : a.corrections[item.id] ? "done" : "next"}
          />
        ))}
      </div>
      <div className="dino-playboard">
        <div className="dino-story">
          {a.team && (
            <div className="dino-feedback">
              <b>
                {copy.team} · {index % 2 ? "B → A" : "A → B"}
              </b>
              {copy.swap}
            </div>
          )}
          <h1>{a.story?.title || a.title.split(" · ").slice(1).join(" · ") || a.title}</h1>
          {mystery && <ClueBook story={a.story} juniors={juniors} final={last} />}
          {q.play.frames ? (
            <StoryPictures frames={q.play.frames} />
          ) : q.play.art ? (
            q.play.kind !== "spot" && <Illustration art={q.play.art} />
          ) : (
            q.play.kind !== "paint" &&
            !mystery && <Scene round={a} index={index} won={won} painted={painted} />
          )}
          {a.story && !q.play.recall && (
            <>
              {(!mystery || !index || last) && <p>{a.story.opening}</p>}
              {a.story.example && (!index || a.questions[index - 1]?.play.recall) && (
                <Example story={a.story} juniors={juniors} copy={copy} onHint={help} />
              )}
            </>
          )}
          {q.play.recall && <strong>{copy.again}</strong>}
          {q.passage && !(mystery && last) && (
            <p className="dino-note" lang="en">
              {q.passage}
            </p>
          )}
        </div>
        <div className="dino-turn" data-junior={q.play.kind}>
          {q.hasAudio && (
            <div className="dino-audio">
              <Listening
                junior={juniors}
                attempt={a.id}
                question={q.audioFrom || id}
                labels={instructions}
              />
            </div>
          )}
          {(q.play.kind !== "memory" || fixing) && (
            <div className="dino-tools">
              {!q.hasAudio && q.play.kind !== "memory" && (
                <Voice
                  copy={juniors}
                  english
                  text={q.play.speech || [q.passage, prompt].filter(Boolean).join(" ")}
                />
              )}
              {!won && !open && (fixing || (!helped && !paintInstructions)) && (
                <button
                  type="button"
                  className="junior-voice"
                  disabled={off}
                  onClick={() => {
                    if (fixing) reveal(true);
                    else help();
                  }}
                >
                  💡 {copy.help}
                </button>
              )}
            </div>
          )}
          {(helped || fixing || open || q.play.kind === "hunt" || paintInstructions) && (
            <div className="dino-hint">
              <p>{a.hints[id] || q.play.help}</p>
              <Voice copy={juniors} text={a.hints[id] || q.play.help} />
            </div>
          )}
          {rows && <PictureRows rows={[rows[1], rows[2]]} />}
          {q.play.visual && q.play.kind !== "compare" && (
            <PictureRows rows={q.play.visual.split("/")} />
          )}
          {fixing && (
            <div ref={feedback} role="status" className="dino-feedback" data-repair="true">
              <strong>{copy.try}</strong>
              {showModel && (
                <>
                  <p>{c.feedback.es}</p>
                  <b lang="en">{c.answer}</b>
                  <Voice copy={juniors} english text={responseVoice} />
                </>
              )}
            </div>
          )}
          <Response
            key={id + String(fixing)}
            q={{ ...q, prompt }}
            input={fixing ? change : input}
            compact
            onMiss={help}
            answer={value}
            painted={painted}
            copy={juniors}
            instruction={instructions[q.type]}
            disabled={off}
            correction={won ? c : null}
            onCheck={ready && !won ? verify : undefined}
          />
          {won && !open && (
            <div ref={feedback} className="dino-feedback" role="status">
              <strong>⭐ {fixed || helped ? copy.fixed : copy.correct}</strong>
              {["order", "word", "spell"].includes(q.play.kind) && <b lang="en">{c.answer}</b>}
              <p>{c.feedback.es}</p>
              <Voice english text={responseVoice} copy={juniors} />
              {mystery && !last && <RevealClue story={a.story} juniors={juniors} index={index} />}
            </div>
          )}
          {won && open && (
            <div ref={feedback}>
              <Model correction={c} copy={copy} juniors={juniors} spoken={spoken} />
            </div>
          )}
          {spoken && !c && <p className="text-sm">{copy.partner}</p>}
          {last && a.story && !a.team && !mystery && (won || open) && (
            <div role="group" aria-label={copy.choose} className="grid gap-3 text-center">
              <strong>{copy.choose}</strong>
              <div className="flex justify-center gap-3">
                {[...new Set([a.story.prize, "🌟", "🏅"])].map((prize) => (
                  <button
                    type="button"
                    key={prize}
                    disabled={off}
                    aria-pressed={(a.souvenir || a.story.prize) === prize}
                    className="rounded-xl border-2 border-line p-2 text-3xl aria-pressed:border-secondary aria-pressed:bg-tint"
                    onClick={() => save({ souvenir: prize })}
                  >
                    {prize}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="dino-actions">
            {open && !won && !ready && !answer.trim() && (
              <button type="button" className="text-link" disabled={off} onClick={advance}>
                {copy.skip}
              </button>
            )}
            {won ? (
              <button type="button" className="btn btn-tertiary" disabled={off} onClick={advance}>
                {mystery && index === 2 ? a.story.labels.solve : last ? copy.finish : copy.next} →
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={off || !ready}
                onClick={verify}
              >
                {open ? copy.model : copy.check}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PictureRows({ rows }) {
  return (
    <div className="dino-rows">
      {rows.map((row, i) => (
        <div key={i} role="group" aria-label={String(i + 1)}>
          {row
            .trim()
            .split(/\s+/)
            .map((icon, j) => (
              <span key={j}>{icon}</span>
            ))}
        </div>
      ))}
    </div>
  );
}
