"use client";
import { useState } from "react";
import SelectField from "@/components/ui/SelectField";
import { useLanguage } from "@/components/ui/Language";

export default function ReportFilters({ range, filter }) {
  const [period, choose] = useState(range.period);
  const { lang } = useLanguage();
  const t = (es, en) => (lang === "en" ? en : es);
  return (
    <form className="panel flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-[1_1_150px]">
        <SelectField
          name="period"
          label={t("Periodo", "Period")}
          choices={{
            month: t("Mensual", "Monthly"),
            year: t("Anual", "Yearly"),
            custom: t("Fechas", "Date range"),
          }}
          value={period}
          onChange={choose}
        />
      </div>
      {period === "month" && (
        <label className="field min-w-0 flex-[1_1_180px]">
          {t("Mes", "Month")}
          <input
            type="month"
            name="month"
            defaultValue={range.from.slice(0, 7)}
            required
            min="2000-01"
            max="2099-12"
          />
        </label>
      )}
      {period === "year" && (
        <label className="field min-w-0 flex-[1_1_110px]">
          {t("Año", "Year")}
          <input
            type="number"
            name="year"
            defaultValue={range.from.slice(0, 4)}
            required
            min="2000"
            max="2099"
          />
        </label>
      )}
      {period === "custom" &&
        ["from", "to"].map((field) => (
          <label key={field} className="field min-w-0 flex-[1_1_148px]">
            {field === "from" ? t("Desde", "From") : t("Hasta", "To")}
            <input
              type="date"
              name={field}
              defaultValue={range[field]}
              min="2000-01-01"
              max="2099-12-31"
              required
            />
          </label>
        ))}
      <div className="min-w-0 flex-[1_1_160px]">
        <SelectField
          name="filter"
          label={t("Ver cuentas", "Show accounts")}
          defaultValue={filter}
          choices={{
            all: t("Todas", "All"),
            paid: t("Con pagos", "Paid"),
            unpaid: t("Sin pagos", "No payments"),
            manual: t("Acceso manual", "Manual access"),
          }}
        />
      </div>
      <button className="btn btn-primary">{t("Aplicar", "Apply")}</button>
    </form>
  );
}
