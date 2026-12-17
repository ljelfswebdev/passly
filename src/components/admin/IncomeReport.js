import Link from "next/link";
import { incomeReport, reportRange } from "@/lib/billing/report";
import ReportFilters from "./ReportFilters";
import { dayKey } from "@/lib/learning/progress";

export default async function IncomeReport({ user, query, base, lang }) {
  const range = reportRange(query);
  const english = lang === "en";
  const t = (es, en) => (english ? en : es);
  const filter = ["paid", "unpaid", "manual"].includes(query.filter) ? query.filter : "all";
  const controls = (
    <ReportFilters
      key={JSON.stringify([range, filter])}
      range={range || reportRange({})}
      filter={filter}
    />
  );
  if (!range)
    return (
      <>
        {controls}
        <p className="panel text-error" role="alert">
          {t(
            "Revisa las fechas. El inicio no puede ser posterior al final.",
            "Check the dates. The start must be on or before the end.",
          )}
        </p>
      </>
    );
  const { total, months, customers } = await incomeReport(user, range);
  const currency = new Intl.NumberFormat(english ? "en-IE" : "es-ES", {
    style: "currency",
    currency: "EUR",
  });
  const amount = (cents) => currency.format(cents / 100);
  const monthly = [...months];
  const max = Math.max(1, ...monthly.map(([, r]) => r.amount));
  const newStudents = monthly.reduce((n, [, r]) => n + r.students, 0);
  const records = customers.filter((row) =>
    filter === "paid"
      ? row.count
      : filter === "unpaid"
        ? !row.count
        : filter === "manual"
          ? ["teacher", "plus", "juniors"].includes(row.override)
          : true,
  );
  const pages = Math.max(1, Math.ceil(records.length / 30));
  const page = Math.min(pages, Math.max(1, parseInt(query.page, 10) || 1));
  const href = (n) =>
    base +
    "/ingresos?" +
    new URLSearchParams({
      ...range,
      month: range.from.slice(0, 7),
      year: range.from.slice(0, 4),
      filter,
      page: String(n),
    });
  const monthName = new Intl.DateTimeFormat(english ? "en-GB" : "es-ES", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <>
      {controls}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          {range.from} – {range.to} · Madrid
        </span>
        <Link href={base + "/ingresos"} className="text-link">
          {t("Mes actual", "This month")}
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          [t("Alumnos actuales", "Current students"), total.students],
          [t("Profesores actuales", "Current teachers"), total.teachers],
          [t("Altas de alumnos", "Student signups"), newStudents],
          [t("Cuentas que pagaron", "Paying accounts"), total.payers.size],
          [t("Facturas pagadas", "Paid invoices"), total.invoices],
          [t("Ingresos brutos", "Gross receipts"), amount(total.amount)],
        ].map(([label, value]) => (
          <div key={label} className="panel grid gap-2">
            <span className="text-sm font-bold text-muted">{label}</span>
            <strong className="h3 tabular-nums">{value}</strong>
          </div>
        ))}
      </div>
      <div className="panel grid min-w-0 gap-4">
        <h2 className="h4">{t("Evolución mensual", "Monthly breakdown")}</h2>
        <p className="text-sm text-muted">
          {t(
            "Altas de cuentas que siguen activas. Los ingresos incluyen las facturas reales verificadas, antes de comisiones, impuestos y devoluciones. El acceso manual no suma ingresos.",
            "Signups include accounts still active today. Gross receipts count verified live invoices before fees, taxes and refunds. Manual access contributes no income.",
          )}
        </p>
        <div
          className="overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label={t("Evolución mensual", "Monthly breakdown")}
        >
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr>
                {[
                  t("Mes", "Month"),
                  t("Nuevos alumnos", "New students"),
                  t("Nuevos profesores", "New teachers"),
                  t("Pagadores", "Payers"),
                  t("Facturas", "Invoices"),
                  t("Ingresos", "Income"),
                ].map((label) => (
                  <th key={label} scope="col" className="p-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthly.map(([key, row]) => (
                <tr key={key} className="border-t border-line">
                  <th scope="row" className="p-3 whitespace-nowrap capitalize">
                    {monthName.format(new Date(key + "-01"))}
                  </th>
                  <td className="p-3">{row.students}</td>
                  <td className="p-3">{row.teachers}</td>
                  <td className="p-3">{row.payers.size}</td>
                  <td className="p-3">{row.invoices}</td>
                  <td className="min-w-32 p-3 font-bold whitespace-nowrap">
                    {amount(row.amount)}
                    <div className="mt-2 h-1.5 rounded-full bg-tint">
                      <div
                        className="h-full rounded-full bg-secondary"
                        style={{ width: (100 * row.amount) / max + "%" }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel grid gap-4">
        <h2 className="h4">
          {t("Pagos por cuenta", "Payments by account")} · {records.length}
        </h2>
        {!records.length && (
          <p>{t("No hay cuentas con este filtro.", "No accounts match this filter.")}</p>
        )}
        {records.slice((page - 1) * 30, page * 30).map((row, index) => (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
            key={index}
          >
            <div className="grid min-w-0 gap-1 wrap-anywhere">
              <strong>{row.name || t("Cuenta eliminada", "Deleted account")}</strong>
              <span>{row.email}</span>
              <span className="text-sm text-muted">
                {row.teacher ? "Teacher" : t("Alumno", "Student")}
                {["teacher", "plus", "juniors"].includes(row.override)
                  ? " · " + t("Acceso manual", "Manual access")
                  : ""}
              </span>
            </div>
            <div className="grid gap-1">
              <strong>
                {row.count
                  ? amount(row.amount)
                  : t("Sin pagos en el periodo", "No payments in period")}
              </strong>
              {row.count > 0 && (
                <span className="text-sm text-muted">
                  {row.count} × {t("factura", "invoice")} · {t("Último pago", "Last payment")}{" "}
                  {dayKey(row.last)} ·{" "}
                  {row.plan === "teacher" ? "Teacher" : row.plan === "juniors" ? "Juniors" : "Plus"}{" "}
                  {row.discount}
                </span>
              )}
            </div>
          </div>
        ))}
        {pages > 1 && (
          <nav className="flex items-center justify-between">
            {page > 1 && (
              <Link className="text-link" href={href(page - 1)}>
                {t("Anterior", "Previous")}
              </Link>
            )}
            <span>
              {page} / {pages}
            </span>
            {page < pages && (
              <Link className="text-link" href={href(page + 1)}>
                {t("Siguiente", "Next")}
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
