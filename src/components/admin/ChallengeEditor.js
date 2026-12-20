"use client";
import {
  proofLabels,
  taskLabels,
  challengeLabels,
  scenarioLabels,
  examLevels,
} from "@/lib/learning/challenge-fields";
import { validateChallenges } from "@/lib/admin/challenges";

export default function ChallengeEditor({ value, en, change }) {
  function inputs(fields, row, update) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {Object.entries(fields).map(([key, pair]) => (
          <label key={key} className="field">
            {pair[en ? 0 : 1]}
            <textarea
              rows={["passage", "model", "writingModel"].includes(key) ? 6 : 2}
              value={row[key] ?? ""}
              onChange={(event) => update({ ...row, [key]: event.target.value })}
            />
          </label>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <label className="field">
        {en ? "Import A2–C1 challenges" : "Importar retos A2–C1"}
        <input
          type="file"
          accept=".json"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              change(validateChallenges(JSON.parse(await file.text())));
            } catch (error) {
              window.alert(error.message);
            }
          }}
        />
      </label>
      {value && (
        <>
          <details>
            <summary>
              {en ? "Learner and classroom controls" : "Controles de práctica y clase"}
            </summary>
            {inputs(challengeLabels, value.labels, (labels) => change({ ...value, labels }))}
          </details>
          {Object.entries(value.levels).map(([route, list]) =>
            list.map((entry, i) => (
              <details key={route + i}>
                <summary>
                  {examLevels[route]} · {i + 1} · {entry.title}
                </summary>
                {inputs(
                  { ...scenarioLabels, ...taskLabels, ...(entry.proof && proofLabels) },
                  entry,
                  (next) =>
                    change({
                      ...value,
                      levels: {
                        ...value.levels,
                        [route]: list.map((item, n) => (n === i ? next : item)),
                      },
                    }),
                )}
              </details>
            )),
          )}
        </>
      )}
    </div>
  );
}
