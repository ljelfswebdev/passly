"use client";

import { useState } from "react";
import { request } from "@/lib/client";
import Link from "../SiteLink";
import Icon from "../ui/Icon";
import SelectField from "../ui/SelectField";
import { Begin } from "./Controls";

function Match({ cards, copy: c }) {
  const [left, pick] = useState("");
  const [right, choose] = useState("");
  const [done, finish] = useState([]);
  const [order] = useState(() =>
    cards.map((_, i) => (i + Math.ceil(cards.length / 2)) % cards.length),
  );
  function test(id, side) {
    const other = side === "term" ? right : left;
    if (id === other) {
      finish([...done, id]);
      pick("");
      choose("");
    } else if (side === "term") pick(id);
    else choose(id);
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {["term", "gloss"].map((side) => (
        <div className="grid auto-rows-fr gap-2" key={side}>
          {(side === "term" ? cards : order.map((i) => cards[i])).map((item) => {
            const selected = (side === "term" ? left : right) === item.id;
            return (
              <button
                type="button"
                key={item.id}
                disabled={done.includes(item.id)}
                aria-pressed={selected}
                lang={side === "term" ? "en" : "es"}
                onClick={() => test(item.id, side)}
                className={
                  "rounded-xl border p-3 font-semibold wrap-anywhere disabled:border-success disabled:bg-success/10 disabled:text-success " +
                  (selected
                    ? left && right
                      ? "border-error bg-error/10"
                      : "border-secondary bg-tint"
                    : "border-line hover:border-secondary")
                }
              >
                {done.includes(item.id) && "✓ "}
                {item[side]}
              </button>
            );
          })}
        </div>
      ))}
      <p className="col-span-full font-bold" role="status">
        {done.length} / {cards.length} {done.length === cards.length && c.done}
      </p>
    </div>
  );
}
function Flashcards({ cards, c, member, saved, save }) {
  const [index, move] = useState(0);
  const [shown, show] = useState(false);
  const [learnt, learn] = useState([]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const pending = cards.filter((q) => !learnt.includes(q.id));
  const item = pending[index % pending.length];
  if (!item)
    return (
      <div className="grid justify-items-center gap-4 py-10">
        <h2 className="h4">{c.done}</h2>
        <button
          className="btn btn-primary"
          onClick={() => {
            learn([]);
            move(0);
          }}
        >
          {c.reset}
        </button>
      </div>
    );
  async function toggle() {
    wait(true);
    fail("");
    try {
      const result = await request("vocabulary", { source: item.source, id: item.id });
      save(result.words);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-bold text-secondary">
          {c.known} · {learnt.length} / {cards.length}
        </span>
        {member ? (
          <button
            onClick={toggle}
            disabled={busy}
            aria-pressed={saved.includes(item.id)}
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-secondary"
          >
            <Icon name="bookmark" filled={saved.includes(item.id)} />
            {saved.includes(item.id) ? c.remove : c.save}
          </button>
        ) : (
          <Link className="text-link text-sm" href="/login?next=/vocabulario">
            {c.login}
          </Link>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div
        className="grid min-h-56 content-center justify-items-center gap-4 rounded-panel bg-tint p-5 text-center"
        aria-live="polite"
      >
        <h2 className="h2 wrap-anywhere" lang="en">
          {item.term}
        </h2>
        <p lang="en" className="max-w-xl text-lg">
          {item.example}
        </p>
        {shown ? (
          <>
            <strong className="text-xl text-secondary">{item.gloss}</strong>
            <p className="max-w-xl">{item.tip}</p>
          </>
        ) : (
          <button className="btn btn-primary btn-small" onClick={() => show(true)}>
            {c.show}
          </button>
        )}
      </div>
      {item.audio && (
        <audio
          key={item.id}
          className="w-full"
          controls
          preload="metadata"
          aria-label={c.listen}
          src={item.audio}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <button
          className="btn btn-primary-outline"
          onClick={() => {
            move(index + 1);
            show(false);
          }}
        >
          {shown ? c.again : c.next}
        </button>
        <button
          className="btn btn-primary"
          onClick={() => {
            learn([...learnt, item.id]);
            show(false);
          }}
        >
          {c.known}
        </button>
      </div>
    </div>
  );
}
export default function Vocabulary({ decks, initial, copy: c, member, saved }) {
  const [id, select] = useState(initial);
  const [mode, setMode] = useState("cards");
  const [words, save] = useState(saved);
  const [query, search] = useState("");
  const [round, restart] = useState(0);
  const current = decks.find((d) => d.id === id);
  const notebook = mode === "saved";
  const cards = notebook
    ? decks.flatMap((d) => d.cards).filter((q) => words.includes(q.id))
    : current.cards;
  const filtered = cards.filter((q) =>
    [q.gloss, q.term, q.example].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const levels = [...new Set(decks.map((d) => d.level))];
  function reset(next) {
    search("");
    setMode(next);
    restart(round + 1);
  }
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="panel grid min-w-0 gap-5 p-5 md:p-7">
        <div className="flex flex-wrap gap-2">
          {["cards", "match", "saved"].map((key) => (
            <button
              key={key}
              className="min-h-11 rounded-lg px-4 font-bold hover:bg-tint aria-pressed:bg-brand aria-pressed:text-white"
              aria-pressed={mode === key}
              onClick={() => reset(key)}
            >
              {c[key]} {key === "saved" && words.length > 0 && words.length}
            </button>
          ))}
        </div>
        {notebook ? (
          <label className="field">
            {c.filter}
            <input value={query} onChange={(e) => search(e.target.value)} />
          </label>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
            <SelectField
              label={c.level}
              choices={Object.fromEntries(levels.map((v) => [v, v]))}
              value={current.level}
              onChange={(level) => select(decks.find((d) => d.level === level).id)}
            />
            <SelectField
              label={c.topic}
              choices={Object.fromEntries(
                decks.filter((d) => d.level === current.level).map((d) => [d.id, d.title]),
              )}
              value={id}
              onChange={select}
            />
          </div>
        )}
        {!filtered.length ? (
          <p className="py-6">{c.empty}</p>
        ) : mode === "match" ? (
          <>
            <Match key={id + round} cards={cards} copy={c} />
            <button className="text-link justify-self-start" onClick={() => reset(mode)}>
              {c.reset}
            </button>
          </>
        ) : (
          <Flashcards
            key={id + mode + round + query + (notebook ? words.length : "")}
            cards={filtered}
            member={member}
            saved={words}
            save={save}
            c={c}
          />
        )}
      </div>
      <aside className="panel grid gap-4 p-5">
        <p className="text-sm font-bold text-secondary">
          {current.level} · {current.title}
        </p>
        <h2 className="h4">{c.choose}</h2>
        {current.sets.map((set) => (
          <Begin key={set.slug} data={{ mode: "paper", slug: set.slug }} small>
            {set.title}
          </Begin>
        ))}
      </aside>
    </div>
  );
}

export function CollectWords({ cards, copy: c, saved }) {
  const [words, save] = useState(saved);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function toggle(card) {
    wait(true);
    fail("");
    try {
      const result = await request("vocabulary", { source: card.source, id: card.id });
      save(result.words);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer font-bold text-secondary">
        {c.saved} · {cards.length}
      </summary>
      {cards.map((card) => (
        <div
          key={card.id}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2"
        >
          <p>
            <strong lang="en">{card.term}</strong> · {card.gloss}
          </p>
          <button
            type="button"
            className="text-link min-h-11"
            disabled={busy}
            aria-pressed={words.includes(card.id)}
            onClick={() => toggle(card)}
          >
            {words.includes(card.id) ? c.remove : c.save}
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
