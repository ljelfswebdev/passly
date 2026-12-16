import { store } from "../db.js";
import { can } from "../admin/definitions.js";
import { RequestError } from "../request-error.js";
import { dayKey } from "../learning/progress.js";
import { paidThrough, teacherAccount, tierOverride } from "./access.js";

export async function recordReceipts(
  user,
  subscription,
  invoices,
  agreement,
  config = process.env,
) {
  const rows = [];
  for (const invoice of invoices) {
    const paidAt = invoice.status_transitions?.paid_at;
    if (
      invoice.livemode !== true ||
      !invoice.id ||
      !Number.isSafeInteger(paidAt) ||
      paidAt <= 0 ||
      invoice.paid_out_of_band ||
      invoice.amount_paid_off_stripe > 0 ||
      !paidThrough(invoice, subscription, config, agreement)
    )
      continue;
    rows.push({
      _id: invoice.id,
      owner: user._id,
      created: paidAt * 1000,
      live: true,
      currency: "eur",
      amount: invoice.amount_paid,
      plan: agreement?.plan === "teacher" ? "teacher" : "plus",
      discount: agreement?.code || "",
    });
  }
  // Reconciliation, renewal and webhook retries can all see the same invoice.
  if (rows.length) await store().insertMissing("receipts", rows);
}

function validDate(value) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function reportRange(params, now = Date.now()) {
  const today = dayKey(now);
  const month = params.month || today.slice(0, 7);
  const year = params.year || today.slice(0, 4);
  switch (params.period || "month") {
    case "month": {
      if (typeof month !== "string" || !validDate(month + "-01")) return null;
      const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0));
      return { period: "month", from: month + "-01", to: end.toISOString().slice(0, 10) };
    }
    case "year":
      return typeof year === "string" && /^20\d\d$/.test(year)
        ? { period: "year", from: year + "-01-01", to: year + "-12-31" }
        : null;
    case "custom": {
      const { from, to } = params;
      return validDate(from) && validDate(to) && from <= to ? { period: "custom", from, to } : null;
    }
    default:
      return null;
  }
}

export async function incomeReport(actor, range) {
  if (!can(actor, "billing")) throw new RequestError("Acceso restringido.", 403);
  const [accounts, receipts] = await Promise.all([
    store().list("users", { role: "student", active: true }, "created", 0, {
      _id: 1,
      name: 1,
      email: 1,
      created: 1,
      active: 1,
      role: 1,
      accountType: 1,
      tierOverride: 1,
      "billing.agreement.plan": 1,
    }),
    store().list("receipts", { live: true, currency: "eur" }, "created", 0),
  ]);
  const row = () => ({ amount: 0, invoices: 0, payers: new Set(), students: 0, teachers: 0 });
  const total = row(),
    months = new Map();
  const start = new Date(range.from.slice(0, 7) + "-01T00:00:00Z");
  while (start.toISOString().slice(0, 7) <= range.to.slice(0, 7)) {
    months.set(start.toISOString().slice(0, 7), row());
    start.setUTCMonth(start.getUTCMonth() + 1);
  }
  const period = (date) => {
    const key = dayKey(date);
    return key >= range.from && key <= range.to ? months.get(key.slice(0, 7)) : null;
  };
  const customers = new Map();
  for (const account of accounts) {
    const teacher =
      teacherAccount(account) ||
      (tierOverride(account) === "auto" && account.billing?.agreement?.plan === "teacher");
    const kind = teacher ? "teachers" : "students";
    total[kind]++;
    const month = period(account.created);
    if (month) month[kind]++;
    customers.set(account._id, {
      name: account.name,
      email: account.email,
      teacher,
      override: tierOverride(account),
      amount: 0,
      count: 0,
    });
  }
  for (const payment of receipts) {
    const month = period(payment.created);
    if (!month) continue;
    for (const entry of [total, month]) {
      entry.invoices++;
      entry.amount += payment.amount;
      entry.payers.add(payment.owner);
    }
    const account = customers.get(payment.owner) ?? {
      name: null,
      teacher: payment.plan === "teacher",
      count: 0,
      amount: 0,
    };
    account.count++;
    account.amount += payment.amount;
    if (!account.last || payment.created > account.last) {
      account.last = payment.created;
      account.plan = payment.plan;
      account.discount = payment.discount;
    }
    customers.set(payment.owner, account);
  }
  return { total, months, customers: [...customers.values()].sort((a, b) => b.amount - a.amount) };
}
