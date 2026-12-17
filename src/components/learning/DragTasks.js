"use client";
import { useRef, useState } from "react";
import { insertTile, repair, repaired, tilesFor, wordChoices } from "@/lib/learning/exercises";
import Icon from "../ui/Icon";
import { speak } from "../juniors/Voice";

// Pointer capture keeps a touch drag alive when the pointer leaves a small tile.
// Plain clicks and keyboard activation always use the same update as a drop.
function useTileDrag(onDrop, spoken = false) {
  const root = useRef(null),
    gesture = useRef(null),
    skipClick = useRef(false);
  const [drag, paint] = useState(null);
  function target(e) {
    const node = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-drop]");
    return node && root.current?.contains(node) ? node.dataset.drop : undefined;
  }
  function tile(id, label, click) {
    return {
      type: "button",
      "data-moving": drag?.id === id || undefined,
      onPointerDown(e) {
        if (!e.isPrimary || e.button !== 0) return;
        skipClick.current = false;
        gesture.current = { id, label, x: e.clientX, y: e.clientY, pointer: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e) {
        const g = gesture.current;
        if (!g || g.pointer !== e.pointerId) return;
        if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
        g.moved = true;
        if (e.clientY < 38) window.scrollBy({ top: -15, behavior: "instant" });
        if (e.clientY > window.innerHeight - 38) window.scrollBy({ top: 15, behavior: "instant" });
        paint({ ...g, x: e.clientX, y: e.clientY, target: target(e) });
      },
      onPointerUp(e) {
        const g = gesture.current;
        if (!g || g.pointer !== e.pointerId) return;
        gesture.current = null;
        paint(null);
        if (g.moved) {
          if (spoken) speak(label, "en-GB");
          skipClick.current = true;
          const zone = target(e);
          if (zone !== undefined) onDrop(id, zone);
        }
      },
      onLostPointerCapture() {
        gesture.current = null;
        paint(null);
      },
      onClick(e) {
        if (e.detail === 0 || !skipClick.current) {
          if (spoken) speak(label, "en-GB");
          click();
        }
        skipClick.current = false;
      },
    };
  }
  const zone = (id) => ({ "data-drop": id, "data-over": drag?.target === String(id) || undefined });
  const ghost = drag && (
    <div aria-hidden="true" className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
      {drag.label}
    </div>
  );
  return { root, tile, zone, ghost };
}
function Reset({ disabled, onClick }) {
  return (
    <button type="button" className="exercise-reset" disabled={disabled} onClick={onClick}>
      <Icon name="repeat" size={16} />
      Reiniciar
    </button>
  );
}
export function Arrange({ q, help, answer, input, correction }) {
  const used = wordChoices(answer);
  const slots = q.slots ?? q.tiles.length;
  const extra = q.tiles.length - slots;
  const lines = q.type === "dialogue";
  function place(id, position) {
    input(insertTile(used, id, position, slots).join(","), false);
  }
  const { root, tile, zone, ghost } = useTileDrag(
    (id, to) => place(id, to === "bank" ? null : to === "end" ? slots : Number(to)),
    !!q.play,
  );
  return (
    <div ref={root} className="grid min-w-0 grid-cols-1 gap-3">
      <p className="body-small text-muted">
        {help}{" "}
        {extra > 0 && (
          <strong className="text-primary">
            {extra === 1 ? "Sobra una ficha." : "Sobran " + extra + " fichas."}
          </strong>
        )}
      </p>
      <div
        role="group"
        aria-label={lines ? "Tu diálogo" : "Tu frase"}
        {...zone("end")}
        className={"drop-area " + (lines ? "grid" : "flex flex-wrap items-center")}
      >
        {!used.length && (
          <span className="m-auto flex items-center gap-2 text-sm font-semibold text-secondary">
            <Icon name="down" size={16} />
            {lines ? "Coloca aquí las frases" : "Coloca aquí las palabras"}
          </span>
        )}
        {used.map((id, i) => (
          <button
            key={id}
            className="word-tile bg-navy text-white"
            aria-label={"Quitar " + q.tiles[id]}
            {...tile(id, q.tiles[id], () => place(id, null))}
            {...zone(i)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              place(id, Math.max(0, i + (["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 1)));
            }}
          >
            {lines && <b className="text-tertiary">{i % 2 ? "B" : "A"}</b>}
            <span lang="en">{q.tiles[id]}</span>
            <Icon name="close" className="ml-auto" size={14} />
          </button>
        ))}
      </div>
      {!correction && (
        <div
          {...zone("bank")}
          role="group"
          aria-label="Fichas disponibles"
          className={"tile-bank " + (lines ? "grid" : "flex flex-wrap")}
        >
          {q.tiles.map((word, id) => (
            <button
              key={id}
              {...tile(id, word, () => place(id, slots))}
              lang="en"
              className="word-tile"
              disabled={used.includes(id) || used.length === slots}
            >
              {word}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <span role="status">
          {used.length} de {slots} {lines ? "frases" : "palabras"}{" "}
          <span lang="en" className="sr-only">
            {used.map((i) => q.tiles[i]).join(" ")}
          </span>
        </span>
        {!correction && <Reset disabled={!used.length} onClick={() => input("", false)} />}
      </div>
      {!correction && used.length > 0 && (
        <p className="text-sm text-muted">
          Pulsa una ficha de arriba para quitarla. Para moverla, arrástrala o usa las flechas del
          teclado.
        </p>
      )}
      {ghost}
    </div>
  );
}
export function SortCards({ q, help, answer, input, correction }) {
  const [chosen, choose] = useState(null);
  const values = (answer || "-".repeat(q.cards.length)).split("");
  function assign(id, to) {
    const next = values.map((v, i) => (i === id ? to : v)).join("");
    input(/^[\-]+$/.test(next) ? "" : next, false);
    choose(null);
  }
  const { root, tile, zone, ghost } = useTileDrag(assign, !!q.play);
  return (
    <div ref={root} className="grid gap-3">
      {help && <p className="body-small text-muted">{help}</p>}
      <div {...zone("-")} className="tile-bank flex min-h-14 flex-wrap">
        {q.cards.map(
          (text, i) =>
            values[i] === "-" && (
              <button
                key={i}
                className="word-tile"
                aria-pressed={chosen === i}
                {...tile(i, text, () => choose(chosen === i ? null : i))}
              >
                {text}
              </button>
            ),
        )}
        {!values.includes("-") && (
          <span className="m-auto font-semibold text-secondary">
            Todas las tarjetas están colocadas
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {q.labels.map((label, n) => (
          <div key={label} className="drop-area grid content-start" {...zone(String(n))}>
            <button
              className="min-h-11 rounded-lg bg-navy px-1 text-sm font-bold text-white wrap-anywhere enabled:hover:bg-brand"
              type="button"
              disabled={chosen === null}
              onClick={() => assign(chosen, String(n))}
            >
              {label}
            </button>
            {q.cards.map(
              (text, i) =>
                values[i] === String(n) && (
                  <button
                    key={i}
                    className="word-tile justify-between border border-line bg-surface text-sm"
                    {...tile(i, text, () => assign(i, "-"))}
                  >
                    {text}
                    <Icon name="close" size={12} />
                  </button>
                ),
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between text-sm font-bold">
        <span role="status">
          {values.filter((v) => v !== "-").length} de {q.cards.length} tarjetas
          {chosen !== null ? " · " + q.cards[chosen] : ""}
        </span>
        {!correction && (
          <Reset
            disabled={!answer && chosen === null}
            onClick={() => {
              choose(null);
              input("", false);
            }}
          />
        )}
      </div>
      {ghost}
    </div>
  );
}
export function Repair({ q, help, answer, input, correction, onCheck }) {
  const current = repair(answer);
  const words = tilesFor(q.prompt);
  const punctuation = q.prompt.match(/[.?!]$/)?.[0];
  const selected = (i) => current && current.start <= i && current.end >= i;
  function edit(start, end, text) {
    input([start, end, text].join(":"), false);
  }
  function select(i) {
    if (!current) return edit(i, i, "");
    const { start, end } = current;
    if (i === start && i === end) return input("", false);
    if (i === end) return edit(start, end - 1, "");
    if (i === start) return edit(start + 1, end, "");
    if ((i === start - 1 || i === end + 1) && end - start < 3)
      return edit(Math.min(i, start), Math.max(i, end), "");
    edit(i, i, "");
  }
  function fill(text, to) {
    if (to === "input" || selected(+to)) {
      if (current) edit(current.start, current.end, text);
    } else edit(+to, +to, text);
  }
  const { root, tile, zone, ghost } = useTileDrag((id, to) => fill(q.replacements[id], to));
  return (
    <div ref={root} className="grid min-w-0 grid-cols-1 gap-4">
      {help && <p className="body-small text-muted">{help}</p>}
      <div
        className="flex flex-wrap items-center gap-1 rounded-xl bg-background p-3"
        role="group"
        aria-label="Frase con error"
      >
        {words.map((word, i) => (
          <button
            key={i}
            type="button"
            {...zone(i)}
            className="fault-word"
            lang="en"
            aria-pressed={!!selected(i)}
            onClick={() => select(i)}
          >
            {word}
          </button>
        ))}
        {punctuation}
      </div>
      <label className="field">
        {current
          ? "Sustituir «" + words.slice(current.start, current.end + 1).join(" ") + "» por"
          : "Tu corrección"}
        <input
          {...zone("input")}
          disabled={!current}
          value={current?.text || ""}
          lang="en"
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          maxLength={120}
          placeholder={current ? "" : "Selecciona el error primero"}
          onChange={(e) => fill(e.target.value, "input")}
          onKeyDown={(e) => {
            if (e.key === "Enter" && onCheck) onCheck();
          }}
        />
      </label>
      {!correction && (
        <div className="tile-bank flex flex-wrap">
          {q.replacements.map((word, i) => (
            <button
              key={i}
              {...tile(i, word, () => fill(word, "input"))}
              className="word-tile"
              aria-pressed={current?.text === word}
              lang="en"
            >
              {word}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span role="status">
          {current?.text && (
            <>
              Tu frase · <strong lang="en">{repaired(q, answer)}</strong>
            </>
          )}
        </span>
        {!correction && <Reset disabled={!answer} onClick={() => input("", false)} />}
      </div>
      {ghost}
    </div>
  );
}
