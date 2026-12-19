"use client";

import { useState } from "react";
import { request } from "@/lib/client";
import { useLanguage } from "../ui/Language";

export default function Sessions() {
  const { lang, t } = useLanguage();
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh(id) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (id) await request("auth/revoke", { device: id });
      setRows((await request("auth/sessions")).devices);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      className="border-t border-line pt-4"
      onToggle={(event) => {
        if (event.currentTarget.open) refresh();
      }}
    >
      <summary className="cursor-pointer font-bold">{t("Sesiones activas")}</summary>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
          >
            <time dateTime={new Date(row.created).toISOString()}>
              {new Date(row.created).toLocaleString(lang)}
            </time>
            {row.current ? (
              <strong>{t("Este dispositivo")}</strong>
            ) : (
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => refresh(row.id)}
              >
                {t("Cerrar sesión")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-error">
          {t(error)}
        </p>
      )}
    </details>
  );
}
