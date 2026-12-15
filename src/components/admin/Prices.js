"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { euros, parseEuros } from "@/lib/billing/money";
import { useLanguage } from "../ui/Language";
import { Tag } from "../ui/Shared";

function Amount({ label, initial }) {
  return (
    <label className="field">
      {label}
      <input
        required
        name="amount"
        inputMode="decimal"
        placeholder="0,00"
        defaultValue={initial ? (initial / 100).toFixed(2).replace(".", ",") : ""}
      />
    </label>
  );
}

export default function Prices({ settings, list }) {
  const { lang, t } = useLanguage();
  const text = (es, en) => (lang === "en" ? en : es);
  const router = useRouter();
  const [saving, transition] = useTransition();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState(settings.enabled);
  const [edit, setEdit] = useState(null);
  const date = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  });

  function save(path, body) {
    setNotice("");
    setError("");
    transition(async () => {
      try {
        await request("admin/" + path, body);
        setNotice(text("Cambios guardados.", "Changes saved."));
        setEdit(null);
        router.refresh();
      } catch (e) {
        setError(t(e.message));
      }
    });
  }

  function saveRule(event, kind) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = parseEuros(String(form.get("amount")));
    const code = String(form.get("code") || "")
      .trim()
      .toUpperCase();
    if (kind === "code" && !edit && list.codes.some((row) => row.code === code)) {
      setError(text("El código ya existe. Pulsa Editar.", "Code already exists. Choose Edit."));
      return;
    }
    save("prices", { kind, version: list.v, amount, code, active: form.has("active") });
  }

  return (
    <div className="grid min-w-0 gap-5">
      <div className="panel grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid gap-2">
            <h2 className="h4" id="payment-label">
              {text("Aceptar pagos", "Accept payments")}
            </h2>
            <div className="flex flex-wrap gap-2">
              <Tag tone={settings.enabled ? "gold" : "green"}>
                {settings.enabled
                  ? text("Pagos activos", "Payments on")
                  : text("Pagos desactivados", "Payments off")}
              </Tag>
              <Tag>
                {settings.mode === "test"
                  ? text("Pruebas", "Test mode")
                  : text("Producción", "Production")}
              </Tag>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-labelledby="payment-label"
            aria-describedby="payment-help"
            aria-checked={enabled}
            disabled={saving || (!settings.enabled && !settings.ready)}
            onClick={() => setEnabled(!enabled)}
            className={
              "flex h-9 w-16 items-center rounded-full p-1 disabled:cursor-not-allowed " +
              (enabled ? "bg-success" : "bg-muted")
            }
          >
            <span
              className={
                "size-7 rounded-full bg-white transition-transform " +
                (enabled ? "translate-x-7" : "")
              }
            />
          </button>
        </div>
        <p id="payment-help" className="text-muted">
          {text(
            "Con los pagos desactivados, solo los alumnos con Plus pueden abrir el contenido Plus. Activar los pagos permite nuevas suscripciones. Desactivarlos no cancela las suscripciones ni los pagos ya iniciados.",
            "With payments off, only Plus members can open Plus content. Enabling payments allows new subscriptions. Switching off does not cancel existing subscriptions or checkouts already in progress.",
          )}
        </p>
        {!settings.ready && (
          <p className="rounded-xl bg-tint p-4 text-sm">
            {text(
              "Para activar los pagos, configura Stripe, su portal y el correo para alumnos. En producción también necesitas el dominio HTTPS propio y POLITEST_LIVE=yes en Vercel.",
              "To enable payments, configure Stripe, its portal and student email. Production also requires your own HTTPS domain and POLITEST_LIVE=yes in Vercel.",
            )}
          </p>
        )}
        {enabled !== settings.enabled && (
          <div className="flex flex-wrap gap-3">
            <button
              className="btn btn-primary"
              disabled={saving}
              onClick={() =>
                save("payments", {
                  version: settings.version,
                  mode: settings.mode,
                  enabled,
                  confirmed: true,
                })
              }
            >
              {enabled
                ? text("Confirmar activación de pagos", "Confirm enabling payments")
                : text("Desactivar pagos", "Disable payments")}
            </button>
            <button
              className="btn btn-primary-outline"
              disabled={saving}
              onClick={() => setEnabled(settings.enabled)}
            >
              {text("Cancelar", "Cancel")}
            </button>
          </div>
        )}
      </div>
      <div className="panel grid gap-4">
        <h2 className="h4">{text("Precio mensual de Plus", "Monthly Plus price")}</h2>
        <p className="text-muted">
          {text(
            "Los cambios solo se aplican a las nuevas suscripciones. Cada alumno conserva el precio contratado en cada renovación.",
            "Changes apply to new subscriptions only. Students keep their agreed monthly rate at renewal.",
          )}
        </p>
        <form
          key={list.v}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => saveRule(e, "base")}
        >
          <Amount initial={list.amount} label={text("Precio normal (€)", "Standard price (€)")} />
          <button className="btn btn-primary" disabled={saving}>
            {text("Guardar precio", "Save price")}
          </button>
        </form>
      </div>
      <div className="panel grid gap-5">
        <h2 className="h4">{text("Códigos de descuento", "Discount codes")}</h2>
        <form
          key={(edit?.code || "new") + list.v}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => saveRule(e, "code")}
        >
          <label className="field">
            {text("Código", "Code")}
            <input
              name="code"
              className="uppercase"
              required
              minLength={3}
              maxLength={32}
              readOnly={!!edit}
              defaultValue={edit?.code || ""}
            />
          </label>
          <Amount
            initial={edit?.amount}
            label={text("Precio final al mes (€)", "Final monthly price (€)")}
          />
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" name="active" defaultChecked={edit?.active ?? true} />
            {text("Código activo", "Code active")}
          </label>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {edit && (
              <button
                type="button"
                className="btn btn-primary-outline"
                onClick={() => setEdit(null)}
              >
                {text("Cancelar", "Cancel")}
              </button>
            )}
            <button className="btn btn-primary" disabled={saving}>
              {edit ? text("Guardar código", "Save code") : text("Crear código", "Create code")}
            </button>
          </div>
        </form>
        {list.codes.map((row) => (
          <div
            key={row.code}
            className="flex flex-wrap items-center gap-3 border-t border-line pt-4"
          >
            <strong className="break-all">{row.code}</strong>
            <Tag tone={row.active ? "green" : "grey"}>
              {row.active ? text("Activo", "Active") : text("Inactivo", "Inactive")}
            </Tag>
            <span>{euros(row.amount)}</span>
            <button type="button" className="text-link ml-auto" onClick={() => setEdit(row)}>
              {t("Editar")}
            </button>
          </div>
        ))}
      </div>
      {(notice || error) && (
        <p
          className={
            "sticky bottom-4 rounded-xl border border-line bg-surface p-4 font-bold shadow-panel " +
            (error ? "text-error" : "text-success")
          }
          role={error ? "alert" : "status"}
        >
          {error || notice}
        </p>
      )}
      <div className="panel grid gap-3">
        <h2 className="h4">{text("Historial de precios", "Price history")}</h2>
        <small>{text("Hora de Madrid", "Madrid time")}</small>
        {list.history.map((row, index) => (
          <div
            key={index}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"
          >
            <time dateTime={new Date(row.created).toISOString()}>{date.format(row.created)}</time>
            <strong className="break-all">
              {row.code || text("Precio normal", "Standard price")}
            </strong>
            {row.code && (
              <span>{row.active ? text("Activo", "Active") : text("Inactivo", "Inactive")}</span>
            )}
            <span className="tabular-nums">
              {row.previous && row.previous !== row.amount && euros(row.previous) + " → "}
              {euros(row.amount)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
