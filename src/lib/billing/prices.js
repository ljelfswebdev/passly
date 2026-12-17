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
  const { amount, juniors, teacher, v } = await priceList();
  return { amount, juniors, teacher, version: v };
});

export function updateMonthlyPrices(current, prices, actor, created = Date.now()) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  for (const plan of ["plus", "juniors", "teacher"]) checkAmount(prices?.[plan]);
  check(
    !current.codes.some((row) => row.active && row.amount >= prices.plus),
    "El precio de Plus debe superar todos los descuentos activos.",
  );
  const next = { ...current, membershipPricing: true, history: [...current.history] };
  for (const plan of ["plus", "juniors", "teacher"]) {
    const field = plan === "plus" ? "amount" : plan;
    const previous = current[field] ?? null;
    const amount = prices[plan];
    if (!current.membershipPricing || previous !== amount) {
      next.history.unshift({ plan, amount, previous, created, actor: actor._id });
    }
    next[field] = amount;
  }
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
    next = updateMonthlyPrices(current, prices, actor);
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
  let quote;
  if (plan === "plus") {
    quote = await quotePrice(input.code);
  } else {
    check(!input.code, "Código no válido.");
    // Read directly again before Checkout to catch edits during a Stripe request.
    const list = await priceList();
    quote = { amount: list[plan], version: list.v, code: "" };
  }
  if (quote.version !== input.version || quote.amount !== input.amount)
    throw new RequestError("El precio ha cambiado. Recarga la página y revisa el importe.", 409);
  return { ...quote, plan };
}
