import { Begin } from "../learning/Controls";
import { Action } from "../ui/Shared";
import { worldNumber } from "@/lib/learning/adventures";
import { Illustration, Landscape } from "./TrailScene";
import Dinosaur from "./Dinosaur";
import Voice from "./Voice";
import Link from "../SiteLink";

export default function Recap({ attempt: a, copy, juniors, studio, next, alternative, classroom }) {
  const home = "/juniors?ruta=" + a.route;
  const earned = a.completed && a.story;
  const mystery = a.mode === "mystery" && a.story?.labels;
  const fixed = a.results.filter((r) => r.repaired);
  const hinted = a.results.filter((r) => r.correct && r.helped && !r.repaired);
  const independent = a.results.filter((r) => r.correct && !r.helped);
  const spoken = a.results.filter((r) => r.spoken);
  const missed = a.results.find((r) => r.correct === false);
  return (
    <div className="dino-round dino-recap">
      {earned && mystery ? (
        <div className="case-award">
          <div className="case-portrait" role="img" aria-label={mystery.art} />
          <span className="dino-stamp">{a.story.prize}</span>
        </div>
      ) : earned && a.story.scene ? (
        <Illustration art={a.story} className="dino-reward">
          <span className="dino-stamp">{a.souvenir || a.story.prize}</span>
        </Illustration>
      ) : (
        <Landscape route={a.route} className="dino-finale">
          <Dinosaur painted={a.picture} variant={worldNumber(a.route)} />
          <span>{earned ? a.souvenir || a.story.prize : "⭐"}</span>
        </Landscape>
      )}
      <div className="panel grid gap-4">
        <h1>{mystery ? mystery.solved : a.team ? copy.team : a.completed ? copy.done : a.title}</h1>
        {mystery && <strong>{a.story.title}</strong>}
        {earned && (
          <>
            <p>{a.story.ending}</p>
            <Voice copy={juniors} text={a.story.ending} />
          </>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {a.score.total > 0 && !a.rehearsal && (
            <strong>
              {copy.unseen} · {independent.length}/{a.score.total}
            </strong>
          )}
          {fixed.length > 0 && (
            <strong>
              {copy.assisted} · {fixed.length}
            </strong>
          )}
          {hinted.length > 0 && !a.rehearsal && (
            <strong>
              {copy.help} · {hinted.length}
            </strong>
          )}
          {spoken.length > 0 && (
            <strong>
              {copy.self} · {spoken.length}
            </strong>
          )}
        </div>
        {mystery && (
          <div className="case-book">
            {a.story.focus.length > 0 && (
              <strong>
                {mystery.focus} · {a.story.focus.join(" · ")}
              </strong>
            )}
            <p>{a.story.home}</p>
          </div>
        )}
        {classroom ? (
          <Action href={classroom} variant="gold">
            {copy.exit}
          </Action>
        ) : a.team ? (
          <div className="grid gap-2">
            <p>{copy.personal}</p>
            <Action href={home + "#mapa"} variant="gold">
              {copy.map}
            </Action>
            <Action href="/profesores" variant="outline">
              {studio.tools}
            </Action>
          </div>
        ) : (
          <>
            {missed && !a.rehearsal && (
              <div className="dino-feedback">
                <Begin data={{ mode: "rehearsal", attempt: a._id }} gold>
                  {copy.again} · {missed.skill}
                </Begin>
              </div>
            )}
            {a.story && next && (
              <Begin data={{ mode: "adventure", route: a.route, stop: next.stop }} gold={!missed}>
                {copy.next} · {next.title}
              </Begin>
            )}
            {mystery && (
              <Action href={home + "#misterio"} variant="gold">
                {mystery.collection} →
              </Action>
            )}
            {earned && !next && !mystery && (
              <Action href={home + "#recuerdos"} variant="gold">
                {copy.collect} →
              </Action>
            )}
            {alternative && (
              <Begin data={{ mode: "paper", slug: alternative.slug }}>
                {studio.improve} · {alternative.title}
              </Begin>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              <Action href={home + "#juegos"} variant="outline">
                {juniors.games || juniors.play}
              </Action>
              <Action href={home} variant="outline">
                {copy.exit}
              </Action>
            </div>
          </>
        )}
        {!classroom && (
          <Link className="text-link" href={"/resultados/" + a._id + "?ver=todas"}>
            {copy.detail} →
          </Link>
        )}
      </div>
    </div>
  );
}
