"use client";
import { useLanguage } from "../ui/Language";
import SelectField from "@/components/ui/SelectField";

import { useState } from "react";
import { request } from "@/lib/client";
import { Form } from "../account/Forms";
export function Workflow({ version, id, action, label }) {
  const { t: tr } = useLanguage();

  return (
    <Form
      path="admin/workflow"
      data={{ id, version, action, confirmed: action === "publish" }}
      reload
      label={label}
      variant={action === "publish" ? "gold" : "outline"}
    >
      {action === "publish" && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" required />
          {tr("He revisado ambos idiomas, el acceso, los enunciados y las claves.")}{" "}
        </label>
      )}
    </Form>
  );
}
export function ImportPanel({ source = null, after, existing = false, baseVersion, dirty }) {
  const { t: tr } = useLanguage();

  const [file, setFile] = useState(""),
    [mode, setMode] = useState(existing ? "update" : "create"),
    [report, set] = useState(null),
    [status, note] = useState(""),
    [busy, wait] = useState(false);
  const raw = source ?? file;
  const valid = report && report.raw === raw && report.mode === mode;
  async function send(commit) {
    wait(true);
    note("");
    try {
      const res = await request("admin/" + (commit ? "commit" : "preview"), {
        raw,
        mode,
        token: commit ? report.token : undefined,
        version: baseVersion,
      });
      if (commit) {
        if (after) after(res);
        else location.reload();
      } else set({ ...res, raw, mode });
    } catch (e) {
      note(e.message);
      set(null);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="panel grid gap-4">
      <h2 className="h4">{source ? tr("Guardar borrador") : tr("Previsualizar importación")}</h2>
      {!source && (
        <>
          <p className="text-muted">
            {tr(
              "Admite un tema, un banco de temas, un simulacro o un certificado v1. Máximo 6 MB y 5.000 registros. Los cambios quedan en borrador.",
            )}{" "}
          </p>
          <label className="field">
            {tr("Archivo JSON")}{" "}
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                set(null);
                setFile("");
                note("");
                if (f?.size > 6000000) return note(tr("El archivo supera los 6 MB."));
                if (f) setFile(await f.text());
              }}
            />
          </label>
        </>
      )}
      <SelectField
        label={tr("Modo")}
        value={mode}
        onChange={setMode}
        disabled={existing}
        choices={{ create: tr("Solo crear"), update: tr("Actualizar por ID estable") }}
      />
      <button
        className="btn btn-primary-outline"
        disabled={busy || !raw || dirty === false}
        onClick={() => send(false)}
      >
        {tr("Revisar cambios")}{" "}
      </button>
      {valid && (
        <>
          {report.samples?.map((sample) => (
            <details key={sample.id} className="rounded-lg bg-background p-4">
              <summary className="font-bold">
                {sample.id} · {tr("Comparar cambios")}
              </summary>
              <div className="mt-3 grid gap-4">
                {sample.fields.map((f) => (
                  <div key={f.path} className="grid gap-2 text-sm">
                    <b className="break-all">{f.path}</b>
                    <div className="grid gap-3 md:grid-cols-2">
                      <p className="rounded bg-surface p-3">
                        <b>{tr("Antes")}</b>
                        <br />
                        {f.before}
                      </p>
                      <p className="rounded bg-tint p-3">
                        <b>{tr("Después")}</b>
                        <br />
                        {f.after}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          ))}
          {report.samples?.length > 0 && (
            <p className="text-sm text-muted">
              {tr("Comparación de hasta 40 campos en los primeros 10 registros modificados.")}{" "}
            </p>
          )}
          <div className="grid max-h-72 gap-1 overflow-y-auto">
            {report.changes.map((c) => (
              <div
                className="flex flex-wrap justify-between gap-2 border-b border-line py-2 text-sm"
                key={c.id}
              >
                <strong>
                  {c.id} · {c.title}
                </strong>
                <span>
                  {tr(c.state)} · {c.before?.slice(0, 6) || "—"} → {c.after.slice(0, 6)}
                </span>
              </div>
            ))}
          </div>
          <button
            className="btn btn-primary"
            disabled={
              busy ||
              report.changes.some((c) => c.state === "conflicto") ||
              report.changes.every((c) => c.state === "sin cambios")
            }
            onClick={() => send(true)}
          >
            {tr("Confirmar y guardar borradores")}{" "}
          </button>
        </>
      )}
      {status && (
        <p role="alert" className="text-error">
          {tr(status)}
        </p>
      )}
    </div>
  );
}
