import { cache } from "react";
import { can } from "../admin/definitions.js";
import { store } from "../db.js";
import { RequestError } from "../request-error.js";
import { fee, teacherFee } from "./access.js";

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

export async function priceList() {
  return (
    (await store().get("settings", "pricing")) ?? {
      _id: "pricing",
      amount: fee,
      codes: [],
      history: [],
      v: 0,
    }
  );
}

// Never send the list of valid codes or the history to a student.
export const publicPrice = cache(async () => {
  const { amount, v } = await priceList();
  return { amount, version: v };
});

export async function savePrice(actor, input) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const { version, amount } = input;
  check(Number.isSafeInteger(version) && version >= 0, "Versión no válida.");
  check(Number.isSafeInteger(amount) && amount >= 50 && amount <= 999999, "Precio no válido.");
  const current = await priceList();
  const created = Date.now();
  let change;
  if (input.kind === "base") {
    check(
      !current.codes.some((row) => row.active && row.amount >= amount),
      "El precio debe superar todos los descuentos activos.",
    );
    change = { amount, previous: current.v ? current.amount : null };
    current.amount = amount;
  } else {
    check(input.kind === "code" && typeof input.active === "boolean", "Código no válido.");
    const code = codeName(input.code);
    const previous = current.codes.find((item) => item.code === code);
    check(
      !input.active || amount < current.amount,
      "El descuento debe ser inferior al precio normal.",
    );
    const rule = { code, active: input.active, amount, updated: created };
    current.codes = [rule, ...current.codes.filter((item) => item.code !== code)];
    change = { ...rule, previous: previous?.amount ?? null };
  }
  current.history.unshift({ ...change, created, actor: actor._id });
  const saved = await store().save("settings", current, version);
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
  if (teacher) {
    check(
      input.plan === "teacher" && input.amount === teacherFee && !input.code,
      "Precio no válido.",
    );
    return { plan: "teacher", amount: teacherFee, code: "" };
  }
  check(!input.plan || input.plan === "plus", "Precio no válido.");
  const quote = await quotePrice(input.code);
  if (quote.version !== input.version || quote.amount !== input.amount)
    throw new RequestError("El precio ha cambiado. Recarga la página y revisa el importe.", 409);
  return quote;
}
