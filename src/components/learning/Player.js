"use client";
import Workshop from "./Workshop";
import { examLevels } from "@/lib/learning/challenge-fields";
import { useRouter } from "next/navigation";
import { useLeaveGuard } from "../SiteLink";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import Image from "next/image";
import { request } from "@/lib/client";
import { answered as hasAnswer, formats, questionImageAlt } from "@/lib/learning/exercises";

import GameRound from "../juniors/GameRound";
import { Response } from "./Response";
import Voice from "../juniors/Voice";
import { palette } from "@/lib/learning/juniors";
import Feedback from "./Feedback";
import { Section, Tag } from "../ui/Shared";
import Icon from "../ui/Icon";
import ReadingTools from "./ReadingTools";
import Listening from "./Listening";
import Modal from "../ui/Modal";

export function Report({ attempt, id, translation = false }) {
  const [message, set] = useState("");
  return (
    <div>
      <button
        type="button"
        className="min-h-11 text-sm font-semibold text-muted underline underline-offset-4"
        disabled={!!message}
        onClick={async () => {
          try {
            await request("attempts/" + attempt + "/report", { id, translation });
            set("Aviso enviado");
          } catch (e) {
            set(e.status === 409 ? "Ya has avisado al equipo" : e.message);
          }
        }}
      >
        {message || (translation ? "Enviar mi traducción para revisión" : "Informar de un error")}
      </button>
    </div>
  );
}
export default function Player({
  initial,
  logged,
  instructions,
  juniors,
  classCode,
  studio,
  playCopy,
  challenges: copy,
}) {
  const [a, set] = useState(initial),
    [index, select] = useState(initial.index),
    [values, change] = useState(initial.answers);
  const [modal, show] = useState(""),
    [status, note] = useState("Guardado"),
    [failed, fail] = useState(""),
    [busy, wait] = useState(false);
  const [remaining, clock] = useState(
    initial.deadline
      ? Math.ceil((initial.deadline - initial.serverTime) / 1000)
      : (initial.pendingAudioSeconds ?? null),
  );
  const version = useRef(initial.v),
    queue = useRef(Promise.resolve(true)),
    draft = useRef(null),
    delay = useRef(null),
    quitting = useRef(false),
    blocked = useRef(null),
    startingAudio = useRef(false),
    heading = useRef(null);
  const q = a.questions[index],
    id = q.id,
    answer = values[id] || "",
    correction = a.corrections[id];
  const painted = {};
  if (q.play?.kind === "paint") {
    for (const item of a.questions) {
      if (item.play?.kind !== "paint" || item.id === id) continue;
      const brush = item.options.find((o) => o.id === values[item.id]);
      if (brush) painted[item.play.part] = palette[brush.text];
    }
  }
  const track = q.audioFrom || id;
  const related = q.hasAudio
    ? a.questions.filter((item) => (item.audioFrom || item.id) === track)
    : [];
  const n = a.questions.length,
    answered = a.questions.filter((q) => hasAnswer(q, values[q.id])).length;
  const classroom = classCode ? "/clase/" + classCode : null;
  const base = classCode ? "classroom/" + classCode + "/" + a.id : "attempts/" + a.id,
    result = classroom ? classroom + "/" + a.id + "?resultado=1" : "/resultados/" + a.id;
  const router = useRouter();
  const destination = useRef(null);
  const leave = useCallback((href) => {
    if (quitting.current) return;
    destination.current = href;
    show("exit");
  }, []);
  useLeaveGuard(leave);
  const go = useCallback(
    (url) => {
      quitting.current = true;
      if (/^https:\/\//i.test(url)) window.location.assign(url);
      else router.replace(url);
    },
    [router],
  );
  const finish = useCallback(
    async (expired) => {
      try {
        wait(true);
        await request(base + "/submit", expired ? {} : { v: version.current });
        go(result);
      } catch (e) {
        fail(e.message);
        wait(false);
        show("");
      }
    },
    [base, go, result],
  );
  // Browser history can leave the route without firing a link event.
  const savePending = useEffectEvent(() => {
    if (draft.current && !quitting.current) void flush();
  });
  const { deadline } = a;
  const serverTime = useEffectEvent(() => a.serverTime);
  useEffect(() => {
    function onHistory() {
      savePending();
    }
    function before(e) {
      if (!quitting.current && (deadline || startingAudio.current || draft.current)) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", before);
    window.addEventListener("popstate", onHistory);
    return () => {
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("popstate", onHistory);
    };
  }, [deadline]);
  useEffect(() => () => clearTimeout(delay.current), []);
  useEffect(() => {
    if (!deadline) return;
    // Anchor once per deadline. Answer saves also return a fresh serverTime.
    const end = performance.now() + deadline - serverTime();
    const timer = setInterval(() => {
      const time = end - performance.now();
      clock(Math.max(0, Math.ceil(time / 1000)));
      if (time <= 0) {
        clearInterval(timer);
        finish(true);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [deadline, finish]);
  const close = useCallback(() => show(""), []);
  function save(patch) {
    if (!patch.startAudio) clearTimeout(delay.current);
    note("Guardando…");
    const packet = {
      request:
        crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
      index,
      ...patch,
    };
    queue.current = queue.current.then(async () => {
      if (blocked.current) return false;
      try {
        const next = await request(base, { ...packet, v: version.current }, "PATCH");
        if (next.submitted) {
          go(result);
          return false;
        }
        version.current = next.v;
        set(next);
        note("Guardado");
        fail("");
        return true;
      } catch (e) {
        blocked.current = packet;
        note("Sin guardar");
        fail(e.message);
        return false;
      }
    });
    return queue.current;
  }
  async function onPlaying(event) {
    if (!a.pendingAudioSeconds || startingAudio.current) return;
    const player = event.currentTarget;
    startingAudio.current = true;
    const saved = await save({ startAudio: true });
    startingAudio.current = false;
    if (!saved) player.pause();
  }
  function input(value, immediate) {
    change({ ...values, [id]: value });
    clearTimeout(delay.current);
    draft.current = { index, value };
    note("Guardando…");
    // Give a quick Next or Check tap time to share the answer request.
    // Timed selections still go straight to the server.
    if (immediate && deadline) flush();
    else delay.current = setTimeout(() => flush(), 450);
  }
  function flush(extra = {}) {
    const patch = { ...draft.current, ...extra };
    draft.current = null;
    clearTimeout(delay.current);
    return Object.keys(patch).length ? save(patch) : queue.current;
  }
  const previousIndex = useRef(index);
  useEffect(() => {
    if (previousIndex.current === index) return;
    previousIndex.current = index;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [index]);

  async function move(target, check = false) {
    wait(true);
    const ok = await flush({
      ...(check && a.practice && { commit: true }),
      ...(target !== index && { nextIndex: target }),
    });
    if (ok && target !== index) {
      select(target);
    }
    wait(false);
  }
  async function confirm() {
    if (remaining === 0) return finish(true);
    wait(true);
    const ok = await flush();
    if (ok) {
      if (modal === "exit")
        return go(destination.current || classroom || (logged ? "/mi-cuenta" : "/"));
      else return finish(false);
    }
    wait(false);
    show("");
  }
  const off = busy || !!failed || remaining === 0;
  const workshop =
    copy &&
    Object.hasOwn(examLevels, a.route) &&
    !a.timed &&
    !a.deadline &&
    !a.pendingAudioSeconds &&
    ["writing", "speaking"].includes(q.type);
  const canCheck = !workshop && a.practice && !correction && hasAnswer(q, answer);
  const casual = a.casual && (!classCode || a.mode === "mystery") && playCopy && juniors;
  async function gameSave(patch) {
    wait(true);
    const ok = await flush(patch);
    wait(false);
    return ok;
  }
  async function exitGame() {
    wait(true);
    if (await flush()) go(classroom || "/juniors?ruta=" + a.route);
    else wait(false);
  }
  async function advance() {
    if (index + 1 < n) return move(index + 1);
    wait(true);
    if (await flush()) return finish(false);
    wait(false);
  }
  const confirmation = (
    <Modal
      open={!!modal}
      onClose={close}
      title={modal === "exit" ? "¿Salir del ejercicio?" : "¿Entregar tus respuestas?"}
    >
      <p>
        {modal === "exit"
          ? "Podrás retomar el intento desde la misma cuenta o este navegador. " +
            (a.deadline ? "El cronómetro seguirá en marcha." : "")
          : `Has respondido ${answered} de ${n}. Las preguntas en blanco o incompletas cuentan en el total.`}
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary-outline" onClick={close}>
          Volver
        </button>
        <button className="btn btn-tertiary" disabled={busy} onClick={confirm}>
          {modal === "exit" ? "Guardar y salir" : "Confirmar entrega"}
        </button>
      </div>
    </Modal>
  );
  if (casual)
    return (
      <>
        {failed && (
          <div className="container my-3" role="alert">
            {failed}{" "}
            <button type="button" className="text-link" onClick={() => location.reload()}>
              Recargar intento
            </button>
          </div>
        )}
        <GameRound
          key={id}
          {...{ a, index, answer, input, heading, off, status, instructions, juniors, advance }}
          save={gameSave}
          check={() => move(index, true)}
          leave={exitGame}
          copy={playCopy}
        />
        {confirmation}
      </>
    );
  return (
    <>
      <div className="border-b border-line bg-surface">
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <h1 className="h5 flex min-w-0 items-center gap-3">
              <Icon name="paper" className="text-secondary" />
              {a.title}
            </h1>
            <div className="flex items-center gap-4">
              {remaining !== null && (
                <strong className="flex items-center gap-2 tabular-nums" role="timer">
                  <Icon name={a.pendingAudioSeconds ? "play" : "clock"} />
                  {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
                </strong>
              )}
              <button className="btn btn-primary-outline btn-small" onClick={() => leave(null)}>
                Salir <Icon name="exit" size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <Section
        spacing="small"
        layout={
          a.challenge
            ? "mx-auto grid max-w-3xl grid-cols-1 gap-5"
            : "mx-auto grid max-w-[1120px] grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]"
        }
      >
        <div data-junior={q.play?.kind} className="panel grid grid-cols-1 gap-4 sm:gap-5">
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-secondary" ref={heading} tabIndex={-1}>
                Pregunta {index + 1} de {n}
              </span>
              <span role="status" className="body-small text-muted">
                {status}
              </span>
            </div>
            {!a.challenge && (
              <progress aria-label="Preguntas respondidas" max={n} value={answered} />
            )}
          </div>
          {a.challenge && copy && (
            <>
              <div className="quest-steps" role="group" aria-label={copy.step}>
                {a.questions.map((item, i) => (
                  <span
                    key={item.id}
                    className={i < index ? "past" : ""}
                    aria-current={i === index ? "step" : undefined}
                  >
                    {i < index ? "✓" : i + 1}
                  </span>
                ))}
              </div>
              <div className="quest-note" key={"note-" + id}>
                <b>
                  {a.challenge.level} · {q.checkpoint ? copy.bonus : copy.objective}
                </b>
                <p>{q.checkpoint ? q.group : a.challenge.brief}</p>
              </div>
            </>
          )}
          {a.coach && copy && (
            <details className="quest-note">
              <summary>
                {copy.example}
                {a.coach.group && " · " + a.coach.group}
              </summary>
              <p>{a.coach.prompt}</p>
              <Feedback review c={a.coach.example} />
            </details>
          )}
          {failed && (
            <div role="alert" className="grid gap-3 text-error">
              <p>{failed}</p>
              <div className="flex flex-wrap gap-3">
                <button className="btn btn-primary-outline" onClick={() => location.reload()}>
                  Recargar intento
                </button>
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    if (remaining === 0) return finish(true);
                    const pending = blocked.current;
                    blocked.current = null;
                    fail("");
                    if (pending) {
                      wait(true);
                      const ok = await save(
                        pending.startAudio ? pending : { ...pending, value: answer },
                      );
                      if (ok && pending.nextIndex !== undefined) select(pending.nextIndex);
                      wait(false);
                    }
                  }}
                >
                  Reintentar
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tag>
              {q.group || formats[q.type] || (q.options ? "Elige una opción" : "Completa la frase")}
            </Tag>
            <button
              disabled={off}
              aria-pressed={!!a.flags[id]}
              className="flex min-h-11 items-center gap-2 text-sm font-bold text-muted aria-pressed:text-secondary"
              onClick={() => flush({ flag: !a.flags[id] })}
            >
              <Icon name="flag" filled={a.flags[id]} />
              {a.flags[id] ? "Marcada" : "Marcar para revisar"}
            </button>
          </div>
          {q.hasAudio && (
            <Listening
              junior={q.play && juniors}
              classCode={classCode}
              onPlaying={onPlaying}
              waiting={!!a.pendingAudioSeconds}
              studio={!q.play && !a.deadline && !a.pendingAudioSeconds ? studio : null}
              playback={a.playback}
              attempt={a.id}
              question={track}
              labels={instructions}
            />
          )}
          {related.length > 1 && (
            <details key={"preview-" + track} className="rounded-xl border border-line p-4">
              <summary className="font-bold text-secondary">
                {instructions.related} · {related.length}
              </summary>
              <ol lang="en" className="mt-3 grid gap-3">
                {related.map((item) => (
                  <li key={item.id} className={item.id === id ? "font-bold" : ""}>
                    {a.questions.indexOf(item) + 1}. {item.prompt}
                    {item.options && (
                      <p className="text-sm text-muted">
                        {item.options.map((o) => o.text).join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {q.passage && studio ? (
            <ReadingTools passage={q.passage} group={q.group} prompt={q.prompt} copy={studio} />
          ) : (
            q.passage && (
              <div
                key={q.passage}
                lang="en"
                role="region"
                aria-label={q.group}
                tabIndex={q.passage.length > 600 ? 0 : undefined}
                className="max-h-[42svh] overflow-y-auto rounded-xl bg-background p-5 leading-7 whitespace-pre-line"
              >
                {q.passage.split(/(\[\d+\])/g).map((part, i) =>
                  part.match(/^\[\d+\]$/) && q.prompt.startsWith(part) ? (
                    <mark className="rounded bg-tertiary/25 px-1 font-bold text-primary" key={i}>
                      {part}
                    </mark>
                  ) : (
                    part
                  ),
                )}
              </div>
            )
          )}
          {q.image && (
            <Image
              className="mx-auto h-auto max-h-[380px] w-auto max-w-full rounded-xl object-contain"
              src={q.image}
              sizes="(max-width:768px) 90vw,700px"
              width={1086}
              height={362}
              alt={questionImageAlt(q)}
            />
          )}
          {!q.play && instructions[q.type] && (
            <details className="text-sm" key={"help" + id}>
              <summary className="w-fit font-bold text-secondary">¿Cómo se hace?</summary>
              <p className="mt-2 rounded-lg bg-background p-3">{instructions[q.type]}</p>
            </details>
          )}
          {workshop ? (
            <Workshop
              key={id}
              {...{ q, answer, input, off, copy }}
              first={a.drafts?.[id]}
              save={gameSave}
              instruction={instructions[q.type]}
            />
          ) : (
            <Response
              painted={painted}
              copy={juniors}
              key={id}
              q={q}
              instruction={instructions[q.type]}
              answer={answer}
              input={input}
              correction={correction}
              disabled={off}
              onCheck={canCheck ? () => move(index, true) : undefined}
            />
          )}
          {a.practice &&
            a.stage === "easy" &&
            !correction &&
            (a.hints[id] ? (
              <p role="status" className="rounded-lg bg-background p-4">
                {a.hints[id]}
              </p>
            ) : (
              <button
                disabled={off}
                className="flex min-h-11 items-center gap-2 justify-self-start font-semibold text-secondary"
                onClick={() => flush({ hint: true })}
              >
                <Icon name="bulb" />
                Ver pista
              </button>
            ))}
          {correction && <Feedback c={correction} />}
          {correction && q.play && juniors && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-3xl" aria-hidden="true">
                {correction.correct ? "🌟" : "💪"}
              </span>
              <Voice copy={juniors} text={correction.feedback.es} />
              {correction.feedback.en && (
                <Voice copy={juniors} text={correction.feedback.en} english />
              )}
            </div>
          )}
          {a.challenge && copy ? (
            <div className="grid gap-3 border-t border-line pt-4">
              {workshop && <p className="text-sm">{copy.intro}</p>}
              {workshop || correction ? (
                <button
                  className="btn btn-tertiary"
                  disabled={off || (!!workshop && (!a.drafts?.[id] || !answer.trim()))}
                  onClick={advance}
                >
                  {index + 1 === n ? copy.finish : copy.unlock}
                  <Icon name="arrow" />
                </button>
              ) : (
                <button
                  className="btn btn-tertiary"
                  disabled={off || !canCheck}
                  onClick={() => move(index, true)}
                >
                  Comprobar
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <button
                className="btn btn-primary-outline"
                disabled={!index || off}
                onClick={() => move(index - 1)}
              >
                {q.play && <Icon name="back" />} Anterior
              </button>
              {canCheck ? (
                <button
                  className="btn btn-tertiary"
                  disabled={off}
                  onClick={() => move(index, true)}
                >
                  {q.play && <Icon name="check" />} Comprobar
                </button>
              ) : index < n - 1 ? (
                <button className="btn btn-tertiary" disabled={off} onClick={() => move(index + 1)}>
                  {hasAnswer(q, answer) ? "Siguiente" : "Saltar"}
                  <Icon name="arrow" />
                </button>
              ) : (
                <button className="btn btn-tertiary" disabled={off} onClick={() => show("finish")}>
                  {q.play && <Icon name="star" />} Finalizar
                </button>
              )}
            </div>
          )}
        </div>
        {!a.challenge && (
          <aside className="panel grid gap-5 p-5 lg:sticky lg:top-6">
            <div>
              <h2 className="h5">Preguntas</h2>
              <p className="mt-1 text-sm text-muted">
                {a.practice ? "Corrección al comprobar" : "Corrección al entregar"}
              </p>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1.5">
              {a.questions.map((item, i) => (
                <button
                  key={item.id}
                  aria-label={`Pregunta ${i + 1}${a.flags[item.id] ? ", marcada" : ""}${hasAnswer(item, values[item.id]) ? ", respondida" : values[item.id] ? ", incompleta" : ""}`}
                  aria-current={index === i ? "step" : undefined}
                  disabled={off}
                  className={
                    "relative min-h-11 rounded-lg border text-sm font-bold aria-[current]:border-secondary aria-[current]:bg-brand aria-[current]:text-white " +
                    (a.corrections[item.id]
                      ? a.corrections[item.id].correct
                        ? "border-success bg-success/10 text-success"
                        : "border-error bg-error/10 text-error"
                      : hasAnswer(item, values[item.id])
                        ? "border-tint bg-tint text-secondary"
                        : "border-line")
                  }
                  onClick={() => move(i)}
                >
                  {i + 1}
                  {a.flags[item.id] && (
                    <span className="absolute top-1 right-1 size-2 rounded-full bg-tertiary" />
                  )}
                </button>
              ))}
            </div>
            <p className="body-small text-muted">
              {answered} {answered === 1 ? "respondida" : "respondidas"} · {n - answered} en blanco
              <br />
              {Object.values(a.flags).filter(Boolean).length} marcadas
              {a.repeat && " · Con preguntas repetidas"}
            </p>
            <button
              className="btn btn-primary-outline"
              disabled={off}
              onClick={() => show("finish")}
            >
              Entregar intento
            </button>
            {!classCode && (
              <Report
                key={id + String(!!correction)}
                id={id}
                attempt={a.id}
                translation={q.type === "translation" && correction?.correct === false}
              />
            )}
          </aside>
        )}
      </Section>
      {confirmation}
    </>
  );
}
