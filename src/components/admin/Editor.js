"use client";
import { isJunior, juniorLevels, dinosaurParts } from "@/lib/learning/juniors";
import { choicesIn } from "@/lib/admin/messages";
import { useLanguage } from "../ui/Language";
import { useEffect, useState, useRef } from "react";
import { blockTypes, orderItems, templates, questionTypes } from "@/lib/admin/definitions";
import { sentence } from "@/lib/learning/practice-bank";
import { stages } from "@/lib/learning/constants";
import Lesson from "../learning/Lesson";
import { ImportPanel } from "./Actions";
import SelectField from "@/components/ui/SelectField";
import Tabs from "./Tabs";
import CoverField from "./CoverField";
import Image from "next/image";
import { questionImageAlt } from "@/lib/learning/exercises";
const pair = () => ({ es: "", en: "" });
function Field({ label, value, onChange, long = false, options, disabled = false }) {
  if (options)
    return (
      <SelectField
        label={label}
        choices={options}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    );
  const Input = long ? "textarea" : "input";
  return (
    <label className="field">
      {label}
      <Input disabled={disabled} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function Bilingual({ label, value, change, long }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {["es", "en"].map((k) => (
        <Field
          key={k}
          label={label + " · " + k.toUpperCase()}
          long={long}
          value={value[k]}
          onChange={(v) => change({ ...value, [k]: v })}
        />
      ))}
    </div>
  );
}
function block(kind) {
  return { kind, heading: { es: blockTypes[kind], en: "" }, rows: [pair()] };
}
function SortableRepeater({ values, change, render, create, label }) {
  const { t: tr } = useLanguage();

  return (
    <div className="grid gap-4">
      {values.map((item, i) => (
        <div className="grid gap-3 rounded-xl border border-line p-4" key={i}>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-primary-outline btn-small"
              aria-label={tr("Subir")}
              disabled={!i}
              onClick={() => change(orderItems(values, i, i - 1))}
            >
              ↑
            </button>
            <button
              aria-label={tr("Bajar")}
              className="btn btn-primary-outline btn-small"
              disabled={i === values.length - 1}
              onClick={() => change(orderItems(values, i, i + 1))}
            >
              ↓
            </button>
            <button
              className="btn btn-primary-outline btn-small"
              onClick={() => change([...values, structuredClone(item)])}
            >
              {tr("Duplicar")}{" "}
            </button>
            <button
              className="btn btn-primary-outline btn-small"
              onClick={() => change(values.filter((_, j) => j !== i))}
            >
              {tr("Quitar")}{" "}
            </button>
          </div>
          {render(item, (v) => change(values.map((a, j) => (j === i ? v : a))), i)}
        </div>
      ))}
      <button className="btn btn-primary-outline" onClick={() => change([...values, create()])}>
        {label}
      </button>
    </div>
  );
}
function rekey(pack, id) {
  const old = pack.topic.id;
  const replace = (v) => id + v.slice(old.length);
  return {
    ...pack,
    topic: { ...pack.topic, id },
    ...(pack.drills ? { drills: pack.drills.map((q) => ({ ...q, id: replace(q.id) })) } : {}),
    questions: pack.questions.map((q) => ({ ...q, id: replace(q.id) })),
    sets: pack.sets.map((s) => ({
      ...s,
      id: replace(s.id),
      questionIds: s.questionIds.map(replace),
    })),
  };
}
function PatternEditor({ pack, change }) {
  const { t: tr } = useLanguage();
  const [index, choose] = useState(0);
  const [variant, select] = useState(0);
  const pattern = pack.patterns[index];
  const examples = [[pattern.es, pattern.frame], ...(pattern.variants || [])];
  const update = (patch) =>
    change({
      ...pack,
      patterns: pack.patterns.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    });
  function updateFrame(lang, value) {
    if (!variant) update({ [lang === 0 ? "es" : "frame"]: value });
    else
      update({
        variants: pattern.variants.map((pair, i) =>
          i !== variant - 1 ? pair : pair.map((x, j) => (lang === j ? value : x)),
        ),
      });
  }
  return (
    <>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <Field
          label={tr("Estructura de práctica")}
          value={String(index)}
          options={Object.fromEntries(pack.patterns.map((r, i) => [i, i + 1 + " · " + r.frame]))}
          onChange={(v) => {
            choose(Number(v));
            select(0);
          }}
        />
        <Field
          label={tr("Contexto")}
          value={String(variant)}
          options={Object.fromEntries(examples.map((pair, i) => [i, i + 1 + " · " + pair[0]]))}
          onChange={(v) => select(Number(v))}
        />
      </div>
      <p className="text-sm text-muted">
        {tr(
          "Usa @ para el vocabulario y ___ para la forma correcta. Los cambios de vocabulario y de formas afectan a todos los contextos de esta estructura.",
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {examples[variant].map((v, j) => (
          <Field
            key={j}
            label={tr("Enunciado") + " · " + (j ? "EN" : "ES")}
            long
            value={v}
            onChange={(v) => updateFrame(j, v)}
          />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {pattern.forms.map((v, j) => (
          <Field
            key={j}
            label={j ? tr("Distractor") + " " + j : tr("Forma correcta")}
            value={v}
            onChange={(value) =>
              update({ forms: pattern.forms.map((x, k) => (j === k ? value : x)) })
            }
          />
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field
          label={tr("Inicio del diálogo")}
          value={pattern.lead}
          onChange={(lead) => update({ lead })}
        />
        <Field
          label={tr("Respuesta opcional")}
          value={pattern.reply}
          onChange={(reply) => update({ reply: reply || undefined })}
        />
      </div>
      {variant === 0 && (
        <Field
          long
          label={tr(
            "Otras respuestas válidas para este contexto · una por línea, con @ para el vocabulario",
          )}
          value={pattern.alternatives?.join("\n") || ""}
          onChange={(v) => update({ alternatives: v ? v.split("\n") : undefined })}
        />
      )}
      <h3 className="h5">{tr("Vocabulario y vista previa")}</h3>
      {pattern.terms.map((pair, i) => {
        const sample = sentence(pattern, i, variant);
        return (
          <div
            key={i}
            className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_2fr] sm:items-center"
          >
            {pair.map((v, j) => (
              <Field
                key={j}
                label={i + 1 + " · " + (j ? "EN" : "ES")}
                value={v}
                onChange={(value) =>
                  update({
                    terms: pattern.terms.map((row, k) =>
                      k === i ? row.map((x, l) => (j === l ? value : x)) : row,
                    ),
                  })
                }
              />
            ))}
            <div className="grid gap-1 text-sm">
              <p lang="es">{sample.es}</p>
              <p className="font-bold" lang="en">
                {sample.en}
              </p>
            </div>
          </div>
        );
      })}
    </>
  );
}
function Questions({ pack, change, bank = "questions", imageReady, onBusy }) {
  const english = useLanguage().lang === "en";
  const { t: tr } = useLanguage();

  const [filter, set] = useState(""),
    [query, search] = useState("");
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field value={query} label={tr("Buscar pregunta")} onChange={search} />
        {pack.topic && (
          <Field
            label={tr("Etapa")}
            options={{ "": tr("Todas"), ...choicesIn(tr, stages) }}
            value={filter}
            onChange={set}
          />
        )}
      </div>
      {pack[bank].map((q, i) => {
        if ((filter && q.stage !== filter) || !q.prompt.toLowerCase().includes(query.toLowerCase()))
          return null;
        const save = (x) =>
          change({
            ...pack,
            [bank]: pack[bank].map((o, j) => (i === j ? { ...q, ...x } : o)),
          });
        return (
          <details key={q.id} className="rounded-xl border border-line p-4">
            <summary>
              <strong>
                {i + 1} · {q.group || tr(stages[q.stage])}
              </strong>{" "}
              · {q.prompt}
            </summary>
            <div className="mt-5 grid gap-4">
              <p>
                {q.id} · {tr(questionTypes[q.type])}
              </p>
              {pack.topic && (
                <Field
                  label={tr("Objetivo")}
                  options={Object.fromEntries(
                    Object.entries(pack.topic.objectives).map(([k, v]) => [k, v.es]),
                  )}
                  value={q.objective}
                  onChange={(objective) => save({ objective })}
                />
              )}
              {pack.kind === "paper" && (
                <details className="rounded-lg border border-line p-4" open={!!q.image}>
                  <summary className="cursor-pointer font-bold">
                    {tr("Imagen de la pregunta")}
                  </summary>
                  <div className="mt-3 grid gap-3">
                    {imageReady && (
                      <p className="body-small text-muted">
                        {tr("Las imágenes subidas son públicas.")}
                      </p>
                    )}
                    <CoverField
                      ready={imageReady}
                      question
                      onBusy={onBusy}
                      cover={q.image ? { url: q.image, id: q.imageId } : null}
                      change={(image) =>
                        save({
                          image: image?.url,
                          imageId: image?.id,
                          imageAlt: image ? "" : undefined,
                        })
                      }
                    />
                    {q.image && (
                      <Field
                        label={tr("Texto alternativo")}
                        value={questionImageAlt(q)}
                        onChange={(imageAlt) => save({ imageAlt })}
                      />
                    )}
                  </div>
                </details>
              )}
              {pack.kind === "paper" && (
                <details
                  className="rounded-lg border border-line p-4"
                  open={!!(q.audio || q.audioFrom)}
                >
                  <summary className="font-bold">{tr("Grabación MP3")}</summary>
                  <div className="mt-3 grid gap-3">
                    {!q.audio && pack.questions.slice(0, i).some((item) => item.audio) && (
                      <SelectField
                        label={tr("Usar grabación de otra pregunta")}
                        choices={{
                          "": "—",
                          ...Object.fromEntries(
                            pack.questions
                              .slice(0, i)
                              .flatMap((item, index) =>
                                item.audio ? [[item.id, index + 1 + " · " + item.prompt]] : [],
                              ),
                          ),
                        }}
                        value={q.audioFrom || ""}
                        onChange={(value) => save({ audioFrom: value || undefined })}
                      />
                    )}
                    <label className="field">
                      {tr("Grabación MP3")} · 1.35 MB
                      <input
                        type="file"
                        accept="audio/mpeg"
                        onChange={(event) => {
                          const file = event.target.files[0];
                          if (!file) return;
                          const input = event.target;
                          input.setCustomValidity(
                            file.size > 1350000 ? tr("Archivo demasiado grande") : "",
                          );
                          if (!input.reportValidity()) return;
                          const reader = new FileReader();
                          onBusy(true);
                          reader.onload = () =>
                            save({
                              audio: String(reader.result).split(",")[1],
                              audioFrom: undefined,
                            });
                          reader.onloadend = () => onBusy(false);
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {q.audio && (
                      <>
                        <Field
                          long
                          label={tr("Transcripción")}
                          value={q.transcript}
                          onChange={(transcript) => save({ transcript })}
                        />
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => save({ audio: undefined, transcript: undefined })}
                        >
                          {tr("Quitar grabación")}
                        </button>
                      </>
                    )}
                  </div>
                </details>
              )}
              {q.passage && (
                <Field
                  label={tr("Texto")}
                  long
                  value={q.passage}
                  onChange={(passage) => save({ passage })}
                />
              )}
              <Field
                label={tr("Enunciado")}
                value={q.prompt}
                onChange={(prompt) => save({ prompt })}
              />
              {q.play && (
                <>
                  <Field
                    label={english ? "Spanish voice instruction" : "Instrucción de voz en español"}
                    value={q.play.help}
                    onChange={(help) => save({ play: { ...q.play, help } })}
                  />
                  {q.play.part && (
                    <Field
                      label={english ? "Dinosaur part" : "Parte del dinosaurio"}
                      options={Object.fromEntries(dinosaurParts.map((part) => [part, part]))}
                      value={q.play.part}
                      onChange={(part) => save({ play: { ...q.play, part } })}
                    />
                  )}
                  {q.play.grid && (
                    <Field
                      long
                      label={
                        english
                          ? "Letter grid · one row per line"
                          : "Sopa de letras · una fila por línea"
                      }
                      value={q.play.grid.join("\n")}
                      onChange={(text) =>
                        save({ play: { ...q.play, grid: text.toUpperCase().split("\n") } })
                      }
                    />
                  )}
                </>
              )}
              {pack.topic && !q.options && (
                <Field
                  label={tr("Tipo de ejercicio")}
                  options={choicesIn(
                    tr,
                    Object.fromEntries(
                      [
                        "gap",
                        "translation",
                        "pairs",
                        "arrange",
                        "correction",
                        "order",
                        "sort",
                        "dialogue",
                      ].map((k) => [k, questionTypes[k]]),
                    ),
                  )}
                  value={q.type}
                  onChange={(type) =>
                    save({
                      type,
                      pairs: type === "pairs" ? [pair(), pair(), pair()] : undefined,
                      groups:
                        type === "sort"
                          ? [
                              { label: "", items: [""] },
                              { label: "", items: [""] },
                            ]
                          : undefined,
                      turns: type === "dialogue" ? ["", "", ""] : undefined,
                      decoys: undefined,
                      replacements: type === "correction" ? ["", ""] : undefined,
                      accepted: ["sort", "pairs", "dialogue"].includes(type)
                        ? undefined
                        : q.accepted || [""],
                      ignorePunctuation: ["translation", "correction", "arrange"].includes(type),
                      caseSensitive: false,
                    })
                  }
                />
              )}
              {q.groups?.map((g, n) => (
                <div key={n} className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label={tr("Grupo") + " " + (n + 1)}
                    value={g.label}
                    onChange={(label) =>
                      save({ groups: q.groups.map((o, i) => (i === n ? { ...g, label } : o)) })
                    }
                  />
                  <Field
                    label={tr("Tarjetas separadas por |")}
                    value={g.items.join("|")}
                    onChange={(v) =>
                      save({
                        groups: q.groups.map((o, i) =>
                          i === n ? { ...g, items: v.split("|") } : o,
                        ),
                      })
                    }
                  />
                </div>
              ))}
              {q.turns && (
                <Field
                  label={tr("Diálogo en orden, una frase por línea")}
                  long
                  value={q.turns.join("\n")}
                  onChange={(v) => save({ turns: v.split("\n") })}
                />
              )}
              {["arrange", "dialogue"].includes(q.type) && (
                <Field
                  label={tr("Fichas extra separadas por |")}
                  value={q.decoys?.join("|") || ""}
                  onChange={(v) => save({ decoys: v ? v.split("|") : undefined })}
                />
              )}
              {q.type === "correction" && (
                <Field
                  label={tr("Sustituciones y distractores separados por |")}
                  value={q.replacements?.join("|") || ""}
                  onChange={(v) => save({ replacements: v ? v.split("|") : undefined })}
                />
              )}
              {q.pairs && (
                <SortableRepeater
                  values={q.pairs}
                  change={(pairs) => save({ pairs })}
                  create={pair}
                  label={tr("Añadir pareja")}
                  render={(value, change, i) => (
                    <Bilingual
                      label={tr("Pareja") + " " + (i + 1)}
                      value={value}
                      change={change}
                      long={false}
                    />
                  )}
                />
              )}
              {q.type === "translation" && (
                <p className="body-small text-muted">
                  {tr(
                    "Escribe la frase en español y las respuestas en inglés. Se admiten contracciones.",
                  )}
                </p>
              )}
              {q.type === "arrange" && (
                <p className="body-small text-muted">
                  {tr(
                    "La primera respuesta genera las fichas. Usa las mismas palabras en cada variante.",
                  )}
                </p>
              )}
              {q.options?.map((opt, n) => (
                <div className="flex items-end gap-2 [&>label]:grow" key={opt.id}>
                  <Field
                    label={tr("Opción") + " " + (n + 1)}
                    value={opt.text}
                    onChange={(text) =>
                      save({ options: q.options.map((o, j) => (j === n ? { ...o, text } : o)) })
                    }
                  />
                  <input
                    aria-label={tr("Marcar correcta la opción") + " " + (n + 1)}
                    className="mb-4"
                    type="radio"
                    name={q.id}
                    checked={q.answer === opt.id}
                    onChange={() => save({ answer: opt.id })}
                  />
                </div>
              ))}
              {q.accepted && (
                <Field
                  label={tr("Respuestas válidas separadas por |")}
                  value={q.accepted.join("|")}
                  onChange={(v) => save({ accepted: v.split("|") })}
                />
              )}
              {q.model && (
                <Field
                  label={tr("Respuesta orientativa")}
                  value={q.model}
                  long
                  onChange={(model) => save({ model })}
                />
              )}
              {q.weight && (
                <Field
                  label={english ? "Raw marks" : "Puntos brutos"}
                  disabled
                  value={q.weight}
                  onChange={() => {}}
                />
              )}
              {q.credit?.map((row, j) => (
                <Field
                  key={"split" + j}
                  label={
                    english
                      ? "Partial credit · separate the segments with |"
                      : "Crédito parcial · separa los segmentos con |"
                  }
                  value={row}
                  onChange={(text) =>
                    save({ credit: q.credit.map((v, k) => (k === j ? text : v)) })
                  }
                />
              ))}
              {q.reasons?.map((row, j) => (
                <Field
                  key={"why" + j}
                  label={(english ? "Option feedback" : "Explicación de la opción") + " " + (j + 1)}
                  long
                  value={row}
                  onChange={(text) =>
                    save({ reasons: q.reasons.map((v, k) => (k === j ? text : v)) })
                  }
                />
              ))}
              {q.cue &&
                [
                  ["from", "Start (seconds)", "Inicio (segundos)"],
                  ["to", "End (seconds)", "Fin (segundos)"],
                  ["text", "Audio evidence", "Fragmento de audio"],
                ].map(([name, en, es]) => (
                  <Field
                    key={name}
                    label={english ? en : es}
                    value={q.cue[name]}
                    long={name === "text"}
                    onChange={(v) =>
                      save({ cue: { ...q.cue, [name]: name === "text" ? v : Number(v) } })
                    }
                  />
                ))}
              {q.proof && (
                <Field
                  label={english ? "Reading evidence" : "Pista en la lectura"}
                  long
                  value={q.proof}
                  onChange={(proof) => save({ proof })}
                />
              )}
              {q.card &&
                [
                  ["term", "Term", "Expresión"],
                  ["gloss", "Meaning", "Significado"],
                  ["example", "Example sentence", "Ejemplo"],
                  ["tip", "Study tip", "Consejo"],
                ].map(([name, en, es]) => (
                  <Field
                    key={name}
                    label={english ? en : es}
                    value={q.card[name]}
                    onChange={(v) => save({ card: { ...q.card, [name]: v } })}
                  />
                ))}
              <Bilingual
                label={tr("Corrección")}
                value={q.feedback}
                change={(feedback) => save({ feedback })}
                long
              />
            </div>
          </details>
        );
      })}
    </div>
  );
}
export default function Editor({
  initial,
  duplicate,
  editable,
  version,
  base,
  questions = false,
  imageReady,
}) {
  const { t: tr } = useLanguage();

  const [p, set] = useState(() =>
    duplicate
      ? rekey(
          { ...initial, topic: { ...initial.topic, slug: initial.topic.slug + "-copia" } },
          "nuevo-" + initial.topic.id,
        )
      : initial,
  );
  const [tab, choose] = useState(questions ? "questions" : "main"),
    [mobile, narrow] = useState(false),
    [json, write] = useState(""),
    [error, fail] = useState(""),
    [dirty, mark] = useState(duplicate);
  const done = useRef(false);
  const t = p.topic,
    key = "politest:draft:" + (initial.topic || initial).id + (duplicate ? ":copy" : "");
  const paidLabel = (t?.routes ?? [p.route]).some(isJunior) ? "Juniors" : "Plus";
  const [saved, offer] = useState(false);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    offer(!!sessionStorage.getItem(key));
  }, [key]);
  useEffect(() => {
    function warn(e) {
      if (dirty && !done.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(pack) {
    mark(true);
    set(pack);
    fail("");
    try {
      sessionStorage.setItem(key, JSON.stringify(pack));
    } catch {}
  }
  function update(v) {
    change({ ...p, topic: { ...t, ...v } });
  }
  const tabs = [
    { id: "main", label: tr("Datos") },
    ...(t ? [{ id: "blocks", label: tr("Bloques") }] : []),
    ...(p.patterns
      ? [{ id: "patterns", label: tr("Banco de práctica") }]
      : p.drills
        ? [{ id: "drills", label: tr("Por ejercicio") }]
        : []),
    ...(p.questions ? [{ id: "questions", label: tr("Preguntas") }] : []),
    { id: "preview", label: tr("Vista previa") },
    { id: "json", label: "JSON" },
  ];
  return (
    <>
      {saved && (
        <button
          className="btn btn-primary-outline"
          onClick={() => {
            change(JSON.parse(sessionStorage.getItem(key)));
            offer(false);
          }}
        >
          {tr("Recuperar cambios de esta pestaña")}{" "}
        </button>
      )}
      {uploading && <p role="status">{tr("Subiendo imagen…")}</p>}
      <div className="panel grid gap-5" inert={uploading}>
        <Tabs
          tabs={tabs}
          activeTab={tab}
          onChange={(k) => {
            if (
              tab === "json" &&
              json !== JSON.stringify(p, null, 2) &&
              !window.confirm(tr("Hay cambios en el JSON sin aplicar. ¿Quieres descartarlos?"))
            )
              return;
            if (k === "json") write(JSON.stringify(p, null, 2));
            choose(k);
          }}
        />
        <div role="tabpanel" id={"admin-tab-panel-" + tab} className="grid min-w-0 gap-4">
          {tab === "main" && t && (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label={tr("ID estable")}
                  disabled={!duplicate}
                  value={t.id}
                  onChange={(v) => change(rekey(p, v))}
                />
                <Field label="URL" value={t.slug} onChange={(slug) => update({ slug })} />
                <Field
                  label={tr("Módulo")}
                  value={t.module}
                  onChange={(module) => update({ module })}
                />
                <Field
                  label={tr("Acceso")}
                  value={t.access}
                  options={{ free: tr("Gratis"), plus: paidLabel }}
                  onChange={(access) => update({ access })}
                />
                <Field
                  label={tr("Dificultad")}
                  options={{
                    Bases: "Bases",
                    ...juniorLevels,
                    A2: "A2",
                    B1: "B1",
                    B2: "B2",
                    C1: "C1",
                    Ampliación: "Ampliación",
                  }}
                  value={t.level || "A2"}
                  onChange={(level) => update({ level })}
                />
                <Field
                  label={tr("Minutos de lectura")}
                  value={t.minutes || 8}
                  onChange={(v) => update({ minutes: Number(v) })}
                />
                <Field
                  label={tr("Resumen para practicar")}
                  long
                  value={t.summary || ""}
                  onChange={(summary) => update({ summary: summary || undefined })}
                />
                <Field
                  label={tr("Orden")}
                  value={t.order ?? (Number(t.id.slice(1)) || 100)}
                  onChange={(v) => update({ order: Number(v) })}
                />
              </div>
              <Bilingual
                label={tr("Título")}
                value={t.title}
                change={(title) => update({ title })}
              />
              {Object.entries(t.objectives).map(([k, v]) => (
                <Bilingual
                  key={k}
                  label={tr("Objetivo") + " " + k}
                  value={v}
                  change={(row) => update({ objectives: { ...t.objectives, [k]: row } })}
                />
              ))}
            </>
          )}
          {tab === "main" &&
            !t &&
            ["title", "description", "short", "url", "condition", "minutes", "slug", "access"]
              .filter((k) => k in p)
              .map((k) => (
                <Field
                  key={k}
                  label={
                    {
                      title: tr("Título"),
                      description: tr("Descripción"),
                      short: tr("Nombre breve"),
                      url: tr("Fuente"),
                      condition: tr("Condición"),
                      minutes: tr("Duración"),
                      slug: "URL",
                      access: tr("Acceso"),
                    }[k]
                  }
                  long={["condition", "description"].includes(k)}
                  value={p[k]}
                  options={k === "access" ? { free: tr("Gratis"), plus: paidLabel } : null}
                  onChange={(v) => change({ ...p, [k]: k === "minutes" ? Number(v) : v })}
                />
              ))}
          {tab === "main" && p.kind === "route" && (
            <>
              <Field
                label={tr("Nivel")}
                options={{ ...juniorLevels, A2: "A2", B1: "B1", B2: "B2", C1: "C1" }}
                value={p.level}
                onChange={(level) => change({ ...p, level })}
              />
              <Field
                label={tr("Modelos oficiales")}
                value={p.samples}
                onChange={(samples) => change({ ...p, samples: samples || undefined })}
              />
              {p.parts.map((part, i) => (
                <fieldset key={i} className="grid gap-3">
                  {part.map((text, j) => (
                    <Field
                      key={j}
                      label={tr(["Componente", "Duración", "Estructura"][j])}
                      value={text}
                      onChange={(value) =>
                        change({ ...p, parts: p.parts.with(i, part.with(j, value)) })
                      }
                    />
                  ))}
                  <Field
                    long
                    label={tr("Estrategia")}
                    value={p.tips?.[i]}
                    onChange={(value) =>
                      change({ ...p, tips: (p.tips || p.parts.map(() => "")).with(i, value) })
                    }
                  />
                </fieldset>
              ))}
            </>
          )}
          {tab === "main" && p.kind === "paper" && (
            <Field
              label={tr("Nombre del simulacro completo")}
              value={p.mock || ""}
              onChange={(v) => change({ ...p, mock: v || undefined })}
            />
          )}
          {tab === "main" && p.kind === "paper" && (
            <Field
              label={tr("Componente")}
              value={p.component === undefined ? "" : String(p.component)}
              options={{ "": "—", 0: "1", 1: "2", 2: "3", 3: "4" }}
              onChange={(v) => change({ ...p, component: v === "" ? undefined : Number(v) })}
            />
          )}
          {tab === "main" && p.kind === "paper" && p.programme && (
            <fieldset className="grid gap-3 rounded-xl border border-line p-4">
              <legend>
                {tr("Programa de audio")} · {p.minutes} min
              </legend>
              {Object.entries({
                continuous: "Etiqueta de la prueba completa",
                individual: "Etiqueta de la escucha individual",
                help: "Ayuda para el audio completo",
              }).map(([key, label]) => (
                <Field
                  key={key}
                  label={tr(label)}
                  value={p.programme[key]}
                  long={key === "help"}
                  onChange={(text) => change({ ...p, programme: { ...p.programme, [key]: text } })}
                />
              ))}
              <button
                type="button"
                className="btn btn-primary-outline btn-small"
                onClick={() => change({ ...p, programme: undefined })}
              >
                {tr("Quitar programa y conservar pistas")}
              </button>
            </fieldset>
          )}
          {tab === "blocks" && t && (
            <>
              {duplicate && (
                <SelectField
                  label={tr("Iniciar con una estructura nueva")}
                  defaultValue=""
                  choices={{
                    "": tr("Conservar los bloques existentes"),
                    tense: tr("Tiempo verbal"),
                    comparison: tr("Comparación"),
                    preposition: tr("Tabla de preposiciones"),
                    vocabulary: tr("Vocabulario"),
                  }}
                  onChange={(type) => {
                    if (type) update({ blocks: templates[type].map(block) });
                  }}
                />
              )}
              <SortableRepeater
                values={t.blocks}
                change={(blocks) => update({ blocks })}
                label={tr("Añadir bloque")}
                create={() => block("use")}
                render={(b, save) => (
                  <details>
                    <summary className="font-bold">{b.heading.es || tr("Bloque")}</summary>
                    <div className="mt-4 grid gap-4">
                      <Field
                        label={tr("Tipo de bloque")}
                        options={choicesIn(tr, blockTypes)}
                        value={b.kind}
                        onChange={(kind) => save({ ...b, kind })}
                      />
                      <Bilingual
                        label={tr("Título")}
                        value={b.heading}
                        change={(heading) => save({ ...b, heading })}
                      />
                      <SortableRepeater
                        label={tr("Añadir fila")}
                        values={b.rows}
                        change={(rows) => save({ ...b, rows })}
                        create={pair}
                        render={(r, fn) => (
                          <Bilingual label={tr("Texto")} value={r} change={fn} long />
                        )}
                      />
                    </div>
                  </details>
                )}
              />
            </>
          )}
          {tab === "patterns" && <PatternEditor pack={p} change={change} />}
          {tab === "drills" && <Questions pack={p} change={change} bank="drills" />}
          {tab === "questions" && (
            <Questions pack={p} change={change} imageReady={imageReady} onBusy={setUploading} />
          )}
          {tab === "preview" && (
            <>
              <button className="btn btn-primary-outline" onClick={() => narrow(!mobile)}>
                {mobile ? tr("Ver escritorio") : tr("Ver móvil")}
              </button>
              <div className={mobile ? "mx-auto w-full min-w-0 max-w-[375px]" : "min-w-0"}>
                {t ? (
                  <div lang="es">
                    <Lesson preview initial="both" blocks={t.blocks} />
                  </div>
                ) : (
                  <div className="grid gap-4">
                    <h2>{p.title}</h2>
                    <p>{p.description}</p>
                    {p.questions?.map((q) => (
                      <div key={q.id} className="grid gap-2 rounded-lg bg-background p-4">
                        <b>{q.group}</b>
                        <p>{q.passage}</p>
                        {q.audioFrom && (
                          <p>
                            {tr("Usar grabación de otra pregunta")} ·{" "}
                            {p.questions.findIndex((item) => item.id === q.audioFrom) + 1}
                          </p>
                        )}
                        {q.audio && (
                          <>
                            <audio
                              aria-label={tr("Grabación MP3")}
                              preload="none"
                              controls
                              src={"data:audio/mpeg;base64," + q.audio}
                            />
                            <p lang="en" className="whitespace-pre-line">
                              {q.transcript}
                            </p>
                          </>
                        )}
                        {q.image && (
                          <Image
                            src={q.image}
                            alt={questionImageAlt(q)}
                            width={1086}
                            height={362}
                            className="h-auto w-full max-w-xl"
                          />
                        )}
                        <p>{q.prompt}</p>
                        {q.pairs?.map((pair, i) => (
                          <p key={i}>
                            {pair.es} → {pair.en}
                          </p>
                        ))}
                        {q.options?.map((o) => (
                          <p key={o.id}>{o.text}</p>
                        ))}
                      </div>
                    ))}
                    <p>{p.condition}</p>
                  </div>
                )}
              </div>
            </>
          )}
          {tab === "json" && (
            <>
              <label className="field">
                {tr("JSON de la revisión")}{" "}
                <textarea
                  rows={22}
                  className="font-mono"
                  value={json}
                  onChange={(e) => {
                    write(e.target.value);
                    mark(true);
                  }}
                />
              </label>
              <button
                className="btn btn-primary-outline"
                onClick={async () => {
                  try {
                    await requestPreview(json, duplicate);
                    const next = JSON.parse(json);
                    if (
                      next.kind !== p.kind ||
                      (!duplicate && (next.topic || next).id !== (p.topic || p).id)
                    )
                      throw Error(tr("Usa el importador para cambiar de ID."));
                    change(next);
                    choose("main");
                  } catch (e) {
                    fail(e.message);
                  }
                }}
              >
                {tr("Aplicar JSON al editor")}{" "}
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="text-error">
              {tr(error)}
            </p>
          )}
        </div>
      </div>
      {editable && !uploading && tab !== "json" && (
        <ImportPanel
          source={JSON.stringify(p)}
          dirty={dirty}
          existing={!duplicate}
          baseVersion={version}
          after={() => {
            done.current = true;
            sessionStorage.removeItem(key);
            location.assign(
              base +
                "/" +
                (t ? "temario" : p.kind === "paper" ? "simulacros" : "certificados") +
                "/" +
                (t || p).id,
            );
          }}
        />
      )}
    </>
  );
}
async function requestPreview(raw, duplicate) {
  const { request } = await import("@/lib/client");
  await request("admin/preview", { raw, mode: duplicate ? "create" : "update" });
}
