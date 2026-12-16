"use client";
import { useState } from "react";
import { useLanguage } from "../ui/Language";
import { request } from "@/lib/client";

export default function TrialSettings({ initial }) {
  const [{ limited, version, invitations, code }, set] = useState({ ...initial, code: "" });
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const { lang } = useLanguage();
  const text = (es, en) => (lang === "en" ? en : es);
  async function change(operation, id) {
    const question = {
      issue: text(
        "La primera invitación limita el acceso. Compártela solo con un adulto autorizado.",
        "The first invitation limits access. Share only with an approved adult.",
      ),
      revoke: text(
        "¿Revocar esta invitación y su acceso?",
        "Revoke this invitation and its access?",
      ),
      open: text(
        "¿Abrir registros, prácticas, clases y formularios al público? Revisa primero los datos legales y las contraseñas de prueba. Se anularán las invitaciones.",
        "Open registration, exercises, classes and forms to the public? Review legal details and test passwords first. Invitations will be revoked.",
      ),
    };
    if (!window.confirm(question[operation])) return;
    wait(true);
    fail("");
    try {
      set(await request("admin/trial", { operation, id, version, confirmed: true }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="panel grid gap-4" aria-labelledby="trial-title">
      <h2 className="h4" id="trial-title">
        {text("Acceso de prueba", "Trial access")}
      </h2>
      <p>
        {limited
          ? text(
              "Solo por invitación. El catálogo y las solicitudes de privacidad siguen abiertos.",
              "Invitation only. The catalogue and privacy requests remain public.",
            )
          : text("Acceso público", "Public access")}
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy} onClick={() => change("issue")}>
          {text("Crear invitación", "Create invitation")}
        </button>
        {limited && (
          <button
            className="btn btn-primary-outline"
            disabled={busy}
            onClick={() => change("open")}
          >
            {text("Abrir al público", "Open to the public")}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {code && (
        <div className="grid gap-2 rounded-panel bg-tint p-4" role="status">
          <strong>
            {text(
              "Copia la clave ahora. Solo se muestra una vez.",
              "Copy the key now. It is shown only once.",
            )}
          </strong>
          <code className="select-all break-all">{code}</code>
          <a className="text-link" href="/pruebas" target="_blank" rel="noreferrer">
            /pruebas
          </a>
        </div>
      )}
      {invitations.map(({ id, created }) => (
        <div key={id} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {id} ·{" "}
            {new Date(created).toLocaleString(lang === "en" ? "en-GB" : "es-ES", {
              timeZone: "Europe/Madrid",
            })}
          </span>
          <button className="text-link" disabled={busy} onClick={() => change("revoke", id)}>
            {text("Revocar", "Revoke")}
          </button>
        </div>
      ))}
    </div>
  );
}
