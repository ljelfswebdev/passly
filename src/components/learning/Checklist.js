"use client";
import { useState } from "react";
import { request } from "@/lib/client";
export default function Checklist({ attempt, id, criteria, initial }) {
  const [checks, set] = useState(initial || criteria.map(() => false));
  const [state, note] = useState(initial ? "Guardado" : "");
  async function toggle(i) {
    const next = checks.map((v, j) => (i === j ? !v : v));
    note("Guardando…");
    try {
      const r = await request("attempts/" + attempt + "/review", { id, checks: next });
      set(r.checks);
      note("Guardado");
    } catch (e) {
      note(e.message);
    }
  }
  return (
    <fieldset className="grid gap-1" disabled={state === "Guardando…"}>
      <legend className="font-bold">
        Autoevaluación · {checks.filter(Boolean).length}/{criteria.length}
      </legend>
      {criteria.map((label, i) => (
        <label key={i} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={checks[i]} onChange={() => toggle(i)} />
          {label}
        </label>
      ))}
      <span role="status" className="body-small text-muted">
        {state}
      </span>
    </fieldset>
  );
}
