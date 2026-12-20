import { Begin } from "../learning/Controls";
import { Action } from "../ui/Shared";
import { skillHistory } from "@/lib/learning/adventures";
import Dinosaur from "./Dinosaur";
import Voice from "./Voice";

import { Illustration, Landscape } from "./TrailScene";
export { Landscape };
export function StartStop({ route, stop, copy, team = false, children }) {
  if (stop.draft && !team)
    return (
      <Action href={"/intentos/" + stop.draft._id} variant="gold">
        {copy.continue}
      </Action>
    );
  return (
    <Begin
      label={(children || copy.play) + " · " + stop.title}
      gold
      data={{ mode: "adventure", route, stop: stop.stop, team }}
    >
      {children || copy.play}
    </Begin>
  );
}

export function Trail({ route, stops, copy, teacher }) {
  const earned = stops.filter((s) => s.saved).length;
  return (
    <div role="region" aria-label={copy.map} className="grid gap-4" id="mapa">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="h3">{copy.map}</h2>
          <span className="dino-tally" aria-label={copy.collect}>
            🏅 {earned} / {stops.length}
          </span>
        </div>
        <a className="text-link" href="#familias">
          {copy.family} ↓
        </a>
      </div>
      <ol className="dino-trail">
        {stops.map((s) => (
          <li key={s.stop} data-collected={!!s.saved} className={s.scene ? "dino-chapter" : ""}>
            {s.scene && <Illustration art={s} />}
            <span className="dino-pin" aria-hidden="true">
              {s.saved ? s.prize : s.stop + 1}
            </span>
            <strong>
              {s.title}
              {s.scene && (
                <span className="dino-stars" aria-label={s.length + " / 6"}>
                  {"★".repeat(Math.max(1, s.length - 3))}
                </span>
              )}
            </strong>
            <StartStop route={route} stop={s} copy={copy}>
              {s.saved ? copy.retry : copy.play}
            </StartStop>
          </li>
        ))}
      </ol>
      {teacher && (
        <details id="equipos" open className="panel grid gap-3">
          <summary className="font-bold">{copy.team}</summary>
          <p className="my-3">{copy.swap}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {stops.map((s) => (
              <StartStop key={s.stop} route={route} stop={s} team copy={copy}>
                {s.title}
              </StartStop>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function Souvenirs({ history, route, stops, copy, juniors }) {
  const awards = stops.filter((s) => s.saved);
  const artwork = history.find((a) => a.route === route && a.picture && a.completed);
  if (!awards.length && !artwork) return null;
  return (
    <div id="recuerdos" role="region" aria-label={copy.collect} className="panel grid gap-4">
      <h2 className="h4">{copy.collect}</h2>
      <div className="flex flex-wrap gap-4">
        {artwork && (
          <div className="dino-postcard">
            <Landscape route={route}>
              <Dinosaur painted={artwork.picture} />
            </Landscape>
            <Action variant="outline" href={"/resultados/" + artwork._id}>
              {juniors.paint}
            </Action>
          </div>
        )}
        {awards.map(({ saved }) => (
          <div key={saved._id} className="dino-postcard">
            {saved.story.scene ? (
              <Illustration art={saved.story}>
                <span className="dino-stamp">{saved.souvenir || saved.story.prize}</span>
              </Illustration>
            ) : (
              <Landscape route={route}>
                <span>{saved.souvenir || saved.story.prize}</span>
              </Landscape>
            )}
            <Action variant="outline" href={"/resultados/" + saved._id}>
              {saved.title}
            </Action>
            <Voice copy={juniors} english text={saved.story.example} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FamilyPanel({ history, route, stops, copy, studio, juniors, games, weekly }) {
  const stats = skillHistory(history, route);
  const latest = history.find((a) => a.route === route && a.story && a.submitted);
  const revisit = stats.due[0];
  const skillList = (rows) =>
    rows
      .slice(-6)
      .map((r) => r.skill)
      .join(" · ") || "—";
  return (
    <details open id="familias" className="panel">
      <summary className="h4">{copy.family}</summary>
      <div className="mt-5 grid gap-5">
        <p>{juniors.family}</p>
        {weekly && <p>{weekly.explanation}</p>}
        <div className="dino-facts">
          <div>
            <b>{copy.unseen}</b>
            <p>{skillList(stats.independent)}</p>
          </div>
          <div>
            <b>{copy.recall}</b>
            <p>{skillList(stats.independent.filter((r) => r.recalled))}</p>
          </div>
          <div>
            <b>{studio.weak}</b>
            <p>{skillList(stats.due)}</p>
          </div>
          <div>
            <b>{copy.assisted}</b>
            <p>{stats.repaired}</p>
          </div>
          <div>
            <b>{copy.self}</b>
            <p>{stats.spoken}</p>
          </div>
        </div>
        {revisit && (
          <div className="justify-self-start">
            <Action href={"/resultados/" + revisit.attempt} variant="outline">
              {copy.again} · {revisit.skill}
            </Action>
          </div>
        )}
        {stops.length > 0 && (
          <p className="rounded-xl bg-tint p-4">
            <strong>{copy.home}</strong> · {latest?.story.home || stops[0].home}
          </p>
        )}
        <p>{copy.bridge}</p>
        <dl className="grid gap-3">
          {[
            ...stops.map((s) => [s.title, s.skill]),
            ...games.map(([kind, , label]) => [label, copy[kind + "Skill"]]),
          ].map(([name, skill], i) => (
            <div key={i} className="grid gap-2 border-b border-line pb-3 sm:grid-cols-[1fr_2fr]">
              <dt className="font-bold">{name}</dt>
              <dd>{skill}</dd>
            </div>
          ))}
        </dl>
        <Action variant="outline" href={"/certificados/" + route}>
          {juniors.title} · Cambridge English
        </Action>
      </div>
    </details>
  );
}
