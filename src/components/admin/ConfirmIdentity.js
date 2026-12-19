"use client";

import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client";
import { useLanguage } from "../ui/Language";
import PasswordField from "../ui/PasswordField";

export default function ConfirmIdentity() {
  const { t } = useLanguage();
  const dialog = useRef(null);
  const pending = useRef([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    function confirm(event) {
      event.preventDefault();
      pending.current.push(event.detail);
      if (!dialog.current.open) dialog.current.showModal();
    }
    async function download(event) {
      const link = event.target.closest?.('a[download][href^="/api/admin/"]');
      if (!link) return;
      event.preventDefault();
      try {
        await request("admin/confirm");
        window.location.assign(link.href);
      } catch (err) {
        window.alert(err.message);
      }
    }
    document.addEventListener("click", download);
    window.addEventListener("passly:confirm", confirm);
    const callbacks = pending.current;
    return () => {
      document.removeEventListener("click", download);
      window.removeEventListener("passly:confirm", confirm);
      for (const resolve of callbacks.splice(0)) resolve(false);
    };
  }, []);

  function finish(success) {
    dialog.current.close();
    setPassword("");
    setError("");
    for (const resolve of pending.current.splice(0)) resolve(success);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await request("auth/reauth", { password });
      finish(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="staff-confirm-title"
      className="panel fixed inset-0 m-auto w-[min(92vw,26rem)] bg-surface text-inherit backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) finish(false);
      }}
    >
      <form method="post" onSubmit={submit} className="grid gap-5">
        <h2 id="staff-confirm-title" className="h4">
          {t("Confirma tu contraseña para continuar.")}
        </h2>
        <PasswordField
          id="confirm-staff-password"
          name="password"
          label={t("Contraseña actual")}
          autoComplete="current-password"
          required
          value={password}
          onChange={setPassword}
        />
        {error && (
          <p role="alert" className="text-error">
            {t(error)}
          </p>
        )}
        <div className="flex gap-3">
          <button className="btn btn-primary" disabled={busy}>
            {t("Continuar")}
          </button>
          <button
            className="btn btn-primary-outline"
            type="button"
            disabled={busy}
            onClick={() => finish(false)}
          >
            {t("Cancelar")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
