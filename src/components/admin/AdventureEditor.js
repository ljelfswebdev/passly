"use client";

import {
  adventureLabels,
  chapterLabels,
  turnLabels,
  weeklyLabels,
  weeklyTeacherLabels,
  caseLabels,
  finaleLabels,
} from "@/lib/learning/adventures";
import { validateAdventures } from "@/lib/admin/adventures";
import SelectField from "../ui/SelectField";

export default function AdventureEditor({ value, change, en }) {
  function inputs(row, labels, edit, practice = false) {
    return Object.entries(labels).map(([key, names]) => {
      const label = names[en ? 0 : 1];
      const update = (text) => edit({ ...row, [key]: text });
      if (key === "sequence" && !["write", "say"].includes(row.kind)) return null;
      if (key === "scene")
        return (
          <label className="field" key={key}>
            {label}
            <input
              type="number"
              min="1"
              max="9"
              value={row.scene || ""}
              onChange={(event) => update(event.target.value)}
            />
          </label>
        );
      if (key === "minimum") {
        if (row.kind !== "write") return null;
        return (
          <label className="field" key={key}>
            {label}
            <input
              type="number"
              min="1"
              max="999"
              value={row.minimum ?? ""}
              onChange={(event) => update(event.target.value)}
            />
          </label>
        );
      }
      if (key === "kind")
        return (
          <SelectField
            key={key}
            label={label}
            value={row.kind}
            onChange={(kind) => {
              const next = { ...row, kind };
              if (kind !== "write") delete next.minimum;
              if (!["write", "say"].includes(kind)) delete next.sequence;
              edit(next);
            }}
            choices={
              en
                ? {
                    pick: "Choose",
                    ...(!practice && { spot: "Find in the picture" }),
                    spell: "Build a word from letters",
                    word: "Type one word",
                    paint: "Paint",
                    compare: "Compare",
                    order: "Order words",
                    ...(!practice && { say: "Speak", write: "Write" }),
                  }
                : {
                    pick: "Elegir",
                    ...(!practice && { spot: "Buscar en el dibujo" }),
                    spell: "Formar una palabra con letras",
                    word: "Escribir una palabra",
                    paint: "Colorear",
                    compare: "Comparar",
                    order: "Ordenar",
                    ...(!practice && { say: "Hablar", write: "Escribir" }),
                  }
            }
          />
        );
      const caption =
        key === "visual" && row.kind === "spot"
          ? en
            ? "Points as x,y percentages in option order"
            : "Puntos x,y en porcentajes según el orden de las opciones"
          : label;
      return (
        <label className="field" key={key}>
          {caption}
          <textarea
            rows={2}
            maxLength={450}
            value={row[key] ?? ""}
            onChange={(e) => update(e.target.value)}
          />
        </label>
      );
    });
  }
  function editChapter(route, index, chapter) {
    const chapters = value.levels[route].map((item, i) => (i === index ? chapter : item));
    change({ ...value, levels: { ...value.levels, [route]: chapters } });
  }
  function editCase(route, index, entry, group = "cases") {
    const { weekly } = value;
    const list = weekly[group][route].map((row, i) => (i === index ? entry : row));
    change({
      ...value,
      weekly: { ...weekly, [group]: { ...weekly[group], [route]: list } },
    });
  }
  return (
    <div className="grid gap-4">
      <label className="field">
        {en ? "Import adventure pack (JSON)" : "Importar aventuras (JSON)"}
        <input
          type="file"
          accept=".json"
          onChange={async (event) => {
            const file = event.target.files[0];
            if (!file) return;
            try {
              const data = JSON.parse(await file.text());
              change(validateAdventures(data));
            } catch {
              window.alert(en ? "Check the JSON file." : "Revisa el archivo JSON.");
            }
          }}
        />
      </label>
      {value && (
        <>
          <details>
            <summary>{en ? "Controls and guidance" : "Controles e indicaciones"}</summary>
            <div className="grid gap-4 sm:grid-cols-2">
              {inputs(value.copy, adventureLabels, (copy) => change({ ...value, copy }))}
            </div>
          </details>
          {value.weekly && (
            <details>
              <summary>{en ? "Weekly mysteries" : "Misterios semanales"}</summary>
              <div className="grid gap-4 sm:grid-cols-2">
                {inputs(value.weekly.labels, weeklyLabels, (labels) =>
                  change({ ...value, weekly: { ...value.weekly, labels } }),
                )}
              </div>
              {value.weekly.teacher && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {inputs(value.weekly.teacher, weeklyTeacherLabels, (teacher) =>
                    change({ ...value, weekly: { ...value.weekly, teacher } }),
                  )}
                </div>
              )}
              {Object.entries(value.weekly.practice || {}).map(([route, list]) =>
                list.map((turn, index) => (
                  <details key={"practice-" + route + index}>
                    <summary>
                      {en ? "Extra practice" : "Práctica adicional"} · {route} · {turn.target}
                    </summary>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {inputs(
                        turn,
                        turnLabels,
                        (updated) => editCase(route, index, updated, "practice"),
                        true,
                      )}
                    </div>
                  </details>
                )),
              )}
              {Object.entries(value.weekly.cases).map(([route, list]) =>
                list.map((entry, index) => (
                  <details key={route + index}>
                    <summary>
                      {route} · {index + 1} · {entry.title}
                    </summary>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {inputs(entry, caseLabels, (updated) => editCase(route, index, updated))}
                    </div>
                    {entry.alternatives?.map((puzzle, position) => (
                      <details key={position}>
                        <summary>
                          {en ? "Alternative finale" : "Desenlace alternativo"} · {position + 1}
                        </summary>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {inputs(puzzle, finaleLabels, (updated) => {
                            const alternatives = entry.alternatives.map((item, i) =>
                              i === position ? updated : item,
                            );
                            editCase(route, index, { ...entry, alternatives });
                          })}
                        </div>
                      </details>
                    ))}
                  </details>
                )),
              )}
            </details>
          )}
          {Object.entries(value.levels).map(([route, chapters]) =>
            chapters.map((chapter, index) => {
              const update = (next) => editChapter(route, index, next);
              return (
                <details key={route + index}>
                  <summary>
                    {route} · {index + 1} · {chapter.title}
                  </summary>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {inputs(chapter, chapterLabels, update)}
                  </div>
                  {chapter.turns.map((turn, i) => (
                    <fieldset className="grid gap-4 sm:grid-cols-2" key={i}>
                      <legend>
                        {en ? "Turn" : "Turno"} {i + 1}
                      </legend>
                      {inputs(turn, turnLabels, (next) =>
                        update({
                          ...chapter,
                          turns: chapter.turns.map((other, j) => (i === j ? next : other)),
                        }),
                      )}
                    </fieldset>
                  ))}
                </details>
              );
            }),
          )}
        </>
      )}
    </div>
  );
}
