"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";
import { euros, parseEuros } from "@/lib/billing/money";
import { plans, terms, planAmount } from "@/lib/billing/terms";
import { planName } from "@/lib/billing/access";
import { useLanguage } from "../ui/Language";
import { Tag } from "../ui/Shared";

function fieldName(plan, term) {
  return term === "monthly" ? plan : term + "-" + plan;
}

function Amount({ label, initial, name = "amount" }) {
  return (
    <label className="field">
      {label}
      <input
        required
        name={name}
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
  const termNames = {
    monthly: text("Precios mensuales", "Monthly prices"),
    quarterly: text("Precios por 3 meses", "Three-month prices"),
    annual: text("Precios anuales", "Annual prices"),
  };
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
    if (!window.confirm(text("¿Confirmas los cambios de facturación?", "Confirm billing changes?")))
      return;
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

  function savePrices(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const prices = { quarterly: {}, annual: {} };
    for (const term of terms) {
      const rates = term === "monthly" ? prices : prices[term];
      for (const plan of plans) {
        const name = fieldName(plan, term);
        const amount = parseEuros(String(form.get(name)));
        if (!amount || amount < 50) {
          setNotice("");
          setError(
            termNames[term] +
              " · " +
              planName(plan) +
              " · " +
              text(
                "Escribe un precio entre 0,50 € y 9999,99 €.",
                "Enter a price between €0.50 and €9999.99.",
              ),
          );
          event.currentTarget.elements.namedItem(name).focus();
          return;
        }
        rates[plan] = amount;
      }
    }
    save("prices", { kind: "plans", version: list.v, prices });
  }

  function saveCode(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = parseEuros(String(form.get("amount")));
    const code = String(form.get("code") || "")
      .trim()
      .toUpperCase();
    if (!edit && list.codes.some((row) => row.code === code)) {
      setError(text("El código ya existe. Pulsa Editar.", "Code already exists. Choose Edit."));
      return;
    }
    save("prices", { kind: "code", version: list.v, amount, code, active: form.has("active") });
  }

  return (
    <div className="grid min-w-0 gap-5">
      <form key={list.v} className="panel grid min-w-0 gap-4" onSubmit={savePrices}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h4">{text("Precios de suscripción", "Subscription prices")}</h2>
          <a href="/precios" target="_blank" rel="noreferrer" className="text-link">
            {text("Ver precios en la web", "View public prices")} ↗
          </a>
        </div>
        {terms.map((term) => (
          <fieldset key={term} className="grid min-w-0 gap-4 md:grid-cols-3">
            <legend className="mb-2 font-bold">{termNames[term]}</legend>
            {plans.map((plan) => (
              <Amount
                key={plan}
                name={fieldName(plan, term)}
                initial={planAmount(list, plan, term)}
                label={planName(plan) + " (€)"}
              />
            ))}
          </fieldset>
        ))}
        <p className="text-sm text-muted">
          {text(
            "Al guardar, la web y el panel del alumno mostrarán estos precios. Stripe los usará en las nuevas suscripciones y los cambios de plan. Quien renueve sin cambiar de plan conservará su tarifa.",
            "Saving updates the website and student dashboard. Stripe uses these prices for new subscriptions and plan changes. Members who renew the same plan keep their agreed rate.",
          )}
        </p>
        <button className="btn btn-primary justify-self-start" disabled={saving}>
          {text("Guardar precios", "Save prices")}
        </button>
      </form>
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
            "Al confirmar con los nueve precios, Passly los valida y configura el portal y el webhook de Stripe. Desactivarlos no cancela las suscripciones ni los pagos ya iniciados.",
            "With all nine price IDs, confirming checks the prices and sets up the Stripe portal and webhook. Switching off does not cancel existing subscriptions or checkouts already in progress.",
          )}
        </p>
        {!settings.ready && (
          <p className="rounded-xl bg-tint p-4 text-sm">
            {text(
              "Para activar los pagos, configura la clave de Stripe, los nueve precios y el correo para alumnos. En producción también necesitas el dominio HTTPS propio y POLITEST_LIVE=yes en el alojamiento.",
              "To enable payments, configure the Stripe secret key, all nine price IDs and student email. Production also requires your own HTTPS domain and POLITEST_LIVE=yes on the host.",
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
      <div className="panel grid gap-5">
        <h2 className="h4">
          {text("Códigos de descuento de Plus mensual", "Discount codes for monthly Plus")}
        </h2>
        <form
          key={(edit?.code || "new") + list.v}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={saveCode}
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
            <strong className="break-all">{row.code || planName(row.plan ?? "plus")}</strong>
            {!row.code && <span>{termNames[row.term ?? "monthly"]}</span>}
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
