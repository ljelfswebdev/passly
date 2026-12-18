import { useState } from "react";
import Link from "next/link";
import SelectField from "@/components/ui/SelectField";
import { parseEuros, euros } from "@/lib/billing/money";
import { exams } from "@/lib/marketing/targeting";
import { Field, Button, panel, grid, actions, submit, useCopy, dollars } from "./Shared";

export function Preferences({ data, send }) {
  const { config: c, usage, pending } = data;
  const t = useCopy();
  return (
    <form
      className={panel}
      key={c.revision}
      onSubmit={submit((values) =>
        send({
          ...values,
          action: "preferences",
          revision: c.revision,
          daily: parseEuros(values.daily),
          monthly: parseEuros(values.monthly),
          prospects: Number(values.prospects),
          articles: Number(values.articles),
          expansion: Boolean(values.expansion),
          reinvest: Number(values.reinvest),
        }),
      )}
    >
      <h2 className="h4">{t("Uso de IA y presupuesto", "AI usage and budget")}</h2>
      <p>
        {t("Estimación de hoy", "Today’s estimate")} {dollars(usage.today)} · {t("Mes", "Month")}{" "}
        {dollars(usage.spent)}
      </p>
      <div className={grid}>
        <Field
          label={t("Límite diario en USD", "Daily limit in USD")}
          name="daily"
          initial={(c.daily / 100).toFixed(2)}
          inputMode="decimal"
          required
        />
        <Field
          label={t("Límite mensual en USD · máximo 10", "Monthly limit in USD · maximum 10")}
          name="monthly"
          initial={(c.monthly / 100).toFixed(2)}
          inputMode="decimal"
          required
        />
      </div>
      <p className="body-small text-muted">
        {t(
          "GPT-5.4 mini. Cada búsqueda reserva 0,33 USD y cada texto 0,02 USD. Se ajusta al consumo estimado al recibir la respuesta. Reservas sin confirmar este mes",
          "GPT-5.4 mini. Each search reserves $0.33 and each text request $0.02. Estimates adjust after a response. Unconfirmed reservations this month",
        )}{" "}
        · {pending}
      </p>
      <a
        className="text-link"
        href="https://platform.openai.com/usage"
        target="_blank"
        rel="noreferrer"
      >
        {t("Consultar el consumo en OpenAI", "Check actual usage at OpenAI")}
      </a>
      <h2 className="h4">{t("Campaña en España", "Spain campaign")}</h2>
      <p className="body-small text-muted">
        {t(
          "Deja los dos filtros vacíos para cubrir toda España. La búsqueda incluye todos los niveles y alterna regiones. Los contenidos rotan entre los siete exámenes. Para Juniors nos dirigimos a familias y docentes.",
          "Leave both filters blank for nationwide coverage. Research includes all levels and rotates priority regions. Content cycles through all seven exams. Juniors content is for parents and teachers.",
        )}
      </p>
      <div className={actions}>
        {exams.map((exam) => (
          <span className="rounded-lg bg-tint px-3 py-2 text-sm" key={exam}>
            {exam}
          </span>
        ))}
      </div>
      <div className={grid}>
        <Field
          label={t("Limitar a una ciudad", "Limit to one city")}
          placeholder={t("Toda España", "All Spain")}
          name="city"
          initial={c.city}
          maxLength={70}
        />
        <Field
          label={t("Limitar a un examen o tema", "Limit to one exam or topic")}
          placeholder={t("Todos los niveles", "All levels")}
          name="focus"
          initial={c.focus}
          maxLength={120}
        />
        <Field
          label={t(
            "Centros y perfiles al día · máximo 10",
            "Daily organisations and profiles · maximum 10",
          )}
          name="prospects"
          type="number"
          min="0"
          max="10"
          initial={c.prospects}
          required
        />
        <Field
          label={t("Artículos por semana · máximo 2", "Weekly articles · maximum 2")}
          name="articles"
          type="number"
          min="0"
          max="2"
          initial={c.articles}
          required
        />
      </div>
      <Field
        label={t(
          "Dominios autorizados separados por comas · vacío para web pública",
          "Allowed domains separated by commas · blank for public web",
        )}
        name="domains"
        initial={c.domains}
        placeholder="example.es, example.org"
        maxLength={450}
      />
      <h2 className="h4">{t("Ampliar la campaña", "Expand the campaign")}</h2>
      <label className="flex items-start gap-2">
        <input name="expansion" type="checkbox" defaultChecked={c.expansion} />
        {t(
          "Añadir una búsqueda de centros los jueves dentro del mismo presupuesto.",
          "Add Thursday organisation research within the same budget.",
        )}
      </label>
      <Field
        label={t(
          "Reinversión sugerida sobre cobros brutos (%)",
          "Suggested reinvestment from gross receipts (%)",
        )}
        name="reinvest"
        type="number"
        min="0"
        max="100"
        initial={c.reinvest}
        required
      />
      <p className="body-small text-muted">
        {t(
          "Solo una recomendación. No se compran anuncios ni se amplía el límite de IA.",
          "Planning only. No ads are purchased and the AI limit stays the same.",
        )}
      </p>
      <div>
        <Button primary>{t("Guardar ajustes", "Save settings")}</Button>
      </div>
    </form>
  );
}

export function Referrals({ data, base, send }) {
  const { codes, stats, config } = data;
  const t = useCopy();
  const [code, setCode] = useState(codes[0]?.code || "");
  const partner = stats.partners.find((p) => p._id === code);
  return (
    <>
      <div className={panel}>
        <h2 className="h4">
          {t("Ingresos del mes", "This month’s receipts")} · {euros(stats.gross)}
        </h2>
        <p>
          {stats.buyers} {t("clientes de pago", "paying customers")} · {stats.invoices}{" "}
          {t("facturas", "invoices")}
        </p>
        <p>
          {t("Reinversión sugerida", "Suggested reinvestment")} ({config.reinvest}%) ·{" "}
          {euros(Math.round((stats.gross * config.reinvest) / 100))}
        </p>
        <Link className="text-link" href={base + "/ingresos"}>
          {t("Consultar ingresos", "View income report")}
        </Link>
      </div>
      <div className={panel}>
        <h2 className="h4">{t("Profesores colaboradores", "Teacher referrals")}</h2>
        <p>
          {t(
            "Asocia un código de descuento Plus con un colaborador. Calculamos su comisión sobre las facturas del mes con ese código, incluidas las renovaciones. Revisa los reembolsos antes de pagar. No hay pagos automáticos.",
            "Assign a Plus discount code to a partner. Estimated commissions use this month’s gross invoices with that code, including renewals, at the current rate. Review refunds before paying. Payouts are manual.",
          )}
        </p>
        <Link className="text-link" href={base + "/precios"}>
          {t("Crear o gestionar códigos", "Create or manage codes")}
        </Link>
        {codes.length > 0 && (
          <form
            className="grid gap-3"
            key={code + partner?.v}
            onSubmit={submit((values) =>
              send({
                action: "partner",
                code,
                name: values.name,
                rate: Number(values.rate),
                version: partner?.v || 0,
              }),
            )}
          >
            <SelectField
              label={t("Código Plus", "Plus code")}
              value={code}
              onChange={setCode}
              choices={Object.fromEntries(
                codes.map((c) => [
                  c.code,
                  c.code + (c.active ? "" : t(" · inactivo", " · inactive")),
                ]),
              )}
            />
            <div className={grid}>
              <Field
                name="name"
                label={t("Colaborador", "Partner")}
                initial={partner?.name}
                required
                maxLength={100}
              />
              <Field
                name="rate"
                label={t("Comisión (%)", "Commission (%)")}
                initial={partner?.rate ?? 0}
                type="number"
                required
                min="0"
                max="100"
              />
            </div>
            <div>
              <Button primary>{t("Guardar acuerdo", "Save agreement")}</Button>
            </div>
          </form>
        )}
        {stats.partners.map((p) => (
          <div key={p._id} className="grid gap-1 border-t border-line pt-4">
            <strong>
              {p.name} · {p._id}
            </strong>
            <p>
              {p.buyers} {t("clientes", "customers")} · {euros(p.gross)} ·{" "}
              {t("Comisión estimada", "Estimated commission")} ({p.rate}%) {euros(p.commission)}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}
