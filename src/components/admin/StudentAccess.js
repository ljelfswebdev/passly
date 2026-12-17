"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../ui/Language";
import SelectField from "@/components/ui/SelectField";
import { request } from "@/lib/client";
import Icon from "../ui/Icon";

export default function StudentAccess({ id, version, current, paid, billing }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [draft, setDraft] = useState(null);
  const [confirmed, confirm] = useState(false);
  const [error, fail] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, transition] = useTransition();
  const tier = draft?.tier ?? current;
  const changed = tier !== current;
  const warning = changed && billing && tier === "free";
  const choices = {
    auto: t("Automático") + " · " + (paid || t("Gratis")),
    plus: t("Plus · Acceso completo") + " · A2–C1",
    juniors: "Juniors · Starters, Movers, Flyers",
    teacher: t("Teacher · Profesor"),
    free: t("Gratis · Acceso limitado"),
  };

  function select(next) {
    setDraft({ tier: next, version });
    confirm(false);
    fail("");
    setSaved(false);
  }
  function save(event) {
    event.preventDefault();
    if (!changed || busy || (warning && !confirmed)) return;
    fail("");
    transition(async () => {
      try {
        await request("admin/tier", {
          id,
          version: draft.version,
          tier,
          confirmBilling: confirmed,
        });
        setSaved(true);
        confirm(false);
        setDraft(null);
        router.refresh();
      } catch (e) {
        fail(e.message);
      }
    });
  }

  return (
    <form className="grid min-w-0 gap-3" onSubmit={save}>
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SelectField
          label={t("Plan del alumno")}
          name="tier"
          choices={choices}
          value={tier}
          disabled={busy}
          onChange={select}
        />
        <button
          type="submit"
          className="btn btn-primary"
          aria-busy={busy}
          disabled={busy || !changed || (warning && !confirmed)}
        >
          {busy ? t("Un momento…") : t("Guardar acceso")}
        </button>
      </div>
      <p className="text-sm text-muted">
        {tier === "auto"
          ? t("La suscripción determina el acceso. Sin un periodo pagado, el plan es Gratis.")
          : tier === "teacher"
            ? t("Acceso a Plus y a sus propias clases. Sin permisos de administración.")
            : tier === "juniors"
              ? "Pre A1 Starters · A1 Movers · A2 Flyers"
              : tier === "plus"
                ? "A2 Key · B1 Preliminary · B2 First · C1 Advanced"
                : t("Solo podrá abrir el contenido gratuito hasta que cambies el plan.")}
      </p>
      {billing && tier !== "auto" && (
        <div className="grid gap-3 rounded-xl border border-tertiary bg-tertiary/10 p-4 text-sm">
          <p className="font-bold">{t("Los pagos de Stripe siguen sin cambios.")}</p>
          {warning && (
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={confirmed}
                required
                disabled={busy}
                onChange={(e) => confirm(e.target.checked)}
              />
              {t(
                "Entiendo que el alumno perderá el acceso a Plus y que Stripe puede seguir cobrando.",
              )}
            </label>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(error)}
        </p>
      )}
      {saved && !busy && (
        <p role="status" className="flex items-center gap-2 text-sm font-bold text-success">
          <Icon name="circle" size={18} /> {t("Acceso actualizado.")}
        </p>
      )}
    </form>
  );
}
