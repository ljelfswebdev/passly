export default function Feedback({ c, review = false }) {
  return (
    <div
      role={review ? undefined : "status"}
      className={
        "answer-feedback grid gap-2 rounded-xl p-4 " +
        (c.correct === null ? "bg-background" : c.correct ? "bg-success/10" : "bg-error/10")
      }
    >
      {!review && (
        <strong className={c.correct ? "text-success" : "text-error"}>
          {c.correct
            ? "¡Correcto!"
            : c.pairs
              ? c.sorted
                ? "Revisa los grupos"
                : "Revisa las parejas"
              : "Revisa tu respuesta"}
        </strong>
      )}
      {c.pairs ? (
        <div className="grid gap-2">
          <strong>
            {c.pairs.filter((p) => p.correct).length} de {c.pairs.length}{" "}
            {c.sorted ? "tarjetas correctas" : "parejas correctas"}
          </strong>
          {c.pairs.map((p) => (
            <div className="rounded-lg bg-surface p-3 text-sm" key={p.es}>
              <b className={p.correct ? "text-success" : "text-error"}>
                {p.correct ? "✓" : "✕"} {p.es}
              </b>
              {!p.correct && p.given && (
                <span className="ml-2 text-muted line-through" lang="en">
                  {p.given}
                </span>
              )}
              <span className="ml-2 font-semibold" lang="en">
                {p.answer}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <>
          {review && (
            <p>
              Tu respuesta ·{" "}
              <strong lang="en" className="whitespace-pre-line">
                {c.given}
              </strong>
            </p>
          )}
          {c.note && <p>{c.note}</p>}
          {(!c.correct || c.alternatives?.length > 0) && (
            <p>
              {c.correct === null || c.alternatives ? "Ejemplo" : "Respuesta correcta"} ·{" "}
              <strong lang="en" className="whitespace-pre-line">
                {c.answer}
              </strong>
            </p>
          )}
          {!!c.alternatives?.length && (
            <details>
              <summary className="text-sm font-semibold">Otras respuestas válidas</summary>
              <ul className="list-disc pl-5" lang="en">
                {c.alternatives.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {c.reason && <p className="font-semibold">{c.reason}</p>}
      <p>{c.feedback.es}</p>
      <p className="text-muted" lang="en">
        {c.feedback.en}
      </p>
    </div>
  );
}
