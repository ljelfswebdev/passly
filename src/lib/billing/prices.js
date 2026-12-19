import { plans, terms, planAmount } from "./terms.js";
import { cache } from "react";
import { can } from "../admin/definitions.js";
import { store } from "../db.js";
import { RequestError } from "../request-error.js";
import { fee, teacherFee, juniorFee, legacyFee } from "./access.js";

function check(ok, message) {
  if (!ok) throw new RequestError(message, 422);
}

function codeName(value) {
  check(
    typeof value === "string" && /^[a-zA-Z0-9_-]{3,32}$/.test(value.trim()),
    "Código no válido.",
  );
  return value.trim().toUpperCase();
}

function checkAmount(amount) {
  check(Number.isSafeInteger(amount) && amount >= 50 && amount <= 999999, "Precio no válido.");
}

export async function priceList() {
  const saved = await store().get("settings", "pricing");
  const list = {
    _id: "pricing",
    amount: fee,
    juniors: juniorFee,
    teacher: teacherFee,
    quarterly: { juniors: 999, plus: 1499, teacher: 3499 },
    annual: { juniors: 3499, plus: 4999, teacher: 11999 },
    codes: [],
    history: [],
    v: 0,
    ...saved,
  };
  // Saving a coupon used to persist the old default rate as well.
  if (!list.membershipPricing && list.amount === legacyFee) list.amount = fee;
  return list;
}

// Only amounts and the revision are public. Never expose discount codes or history.
export const publicPrice = cache(async () => {
  const list = await priceList();
  const rates = (term) => Object.fromEntries(plans.map((plan) => [plan, list[term][plan]]));
  return {
    amount: list.amount,
    juniors: list.juniors,
    teacher: list.teacher,
    quarterly: rates("quarterly"),
    annual: rates("annual"),
    version: list.v,
  };
});

function updatePrices(current, prices, actor, created = Date.now()) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const next = { ...current, membershipPricing: true, history: [...current.history] };
  for (const term of terms) {
    // Older admin forms only submit the three monthly amounts.
    if (term !== "monthly" && !Object.hasOwn(prices || {}, term)) continue;
    if (term !== "monthly") next[term] = {};
    for (const plan of plans) {
      const amount = term === "monthly" ? prices?.[plan] : prices[term]?.[plan];
      checkAmount(amount);
      const previous = planAmount(current, plan, term);
      if (previous !== amount || !current.membershipPricing) {
        next.history.unshift({ plan, term, amount, previous, created, actor: actor._id });
      }
      if (term === "monthly") next[plan === "plus" ? "amount" : plan] = amount;
      else next[term][plan] = amount;
    }
  }
  check(
    !current.codes.some((row) => row.active && row.amount >= next.amount),
    "El precio de Plus debe superar todos los descuentos activos.",
  );
  return next;
}

export async function savePrice(actor, input) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const { version, amount } = input;
  check(Number.isSafeInteger(version) && version >= 0, "Versión no válida.");
  const current = await priceList();
  let next;
  if (input.kind === "plans" || input.kind === "base") {
    const prices =
      input.kind === "base"
        ? { plus: amount, juniors: current.juniors, teacher: current.teacher }
        : input.prices;
    next = updatePrices(current, prices, actor);
  } else {
    check(input.kind === "code" && typeof input.active === "boolean", "Código no válido.");
    checkAmount(amount);
    const code = codeName(input.code);
    const previous = current.codes.find((item) => item.code === code);
    check(
      !input.active || amount < current.amount,
      "El descuento debe ser inferior al precio normal.",
    );
    const created = Date.now();
    const rule = { code, active: input.active, amount, updated: created };
    const change = { ...rule, previous: previous?.amount ?? null, created, actor: actor._id };
    next = {
      ...current,
      membershipPricing: true,
      codes: [rule, ...current.codes.filter((item) => item.code !== code)],
      history: [change, ...current.history],
    };
  }
  const saved = await store().save("settings", next, version);
  return { version: saved.v };
}

export async function quotePrice(code = "") {
  const { amount, codes, v } = await priceList();
  if (code === "") return { amount, code, version: v };
  const name = codeName(code);
  const rule = codes.find((row) => row.code === name && row.active);
  check(rule && rule.amount < amount, "Código no válido.");
  return { amount: rule.amount, code: name, version: v };
}

export async function confirmPrice(input, teacher = false) {
  const plan = input.plan ?? "plus";
  check(teacher ? plan === "teacher" : plan === "plus" || plan === "juniors", "Precio no válido.");
  const { term = "monthly" } = input;
  check(terms.includes(term), "Precio no válido.");
  let quote;
  if (plan === "plus" && term === "monthly") {
    quote = await quotePrice(input.code);
  } else {
    check(!input.code, "Código no válido.");
    // Read directly again before Checkout to catch edits during a Stripe request.
    const list = await priceList();
    quote = { amount: planAmount(list, plan, term), version: list.v, code: "" };
  }
  if (quote.version !== input.version || quote.amount !== input.amount)
    throw new RequestError("El precio ha cambiado. Recarga la página y revisa el importe.", 409);
  return { ...quote, plan, term };
}
