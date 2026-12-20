import { useState } from "react";
import Voice from "./Voice";

export function ClueBook({ story, juniors, final }) {
  const [selected, select] = useState(null);
  const { labels, clues } = story;
  return (
    <aside className="case-book" aria-label={labels.badge}>
      <strong>{final ? labels.solve : labels.badge + " · " + clues.length + "/3"}</strong>
      {final ? (
        <ol className="case-evidence">
          {clues.map((clue, i) => (
            <li key={i}>
              <b>{i + 1}</b>
              <span lang="en">{clue}</span>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <div className="case-envelopes">
            {[0, 1, 2].map((i) => (
              <button
                type="button"
                key={i}
                disabled={!clues[i]}
                aria-pressed={selected === i}
                onClick={() => select(selected === i ? null : i)}
              >
                <span aria-hidden="true">{clues[i] ? "💌" : "🔒"}</span>
                {labels.clue} {i + 1}
              </button>
            ))}
          </div>
          {selected !== null && (
            <div className="grid gap-2">
              <p lang="en">{clues[selected]}</p>
              <Voice copy={juniors} english text={clues[selected]} />
            </div>
          )}
        </>
      )}
    </aside>
  );
}

export function RevealClue({ story, juniors, index }) {
  const { labels, clues } = story;
  return (
    <details className="case-reveal">
      <summary>
        💌 {labels.unlock} · {index + 1}/3
      </summary>
      <div className="case-note">
        <b lang="en">{clues[index]}</b>
        <Voice copy={juniors} english text={clues[index]} />
      </div>
    </details>
  );
}
