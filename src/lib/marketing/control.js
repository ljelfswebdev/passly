import { randomUUID } from "node:crypto";
import { store, update } from "../db.js";
import { dayKey } from "../learning/progress.js";
import { RequestError } from "../request-error.js";
import { connections } from "./connections.js";
export { connections };

export function check(ok, message = "Revisa los datos de marketing.", status = 422) {
  if (!ok) throw new RequestError(message, status);
}

export function text(value, max, required = false) {
  const s = value ?? "";
  check(typeof s === "string" && s.length <= max && (!required || s.trim()));
  return s.trim();
}

export function line(value, max, required = false) {
  const s = text(value, max, required);
  check(!/[\r\n\0]/.test(s));
  return s;
}

export function number(value, max, min = 0) {
  check(Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}

export function scope(env = process.env) {
  return connections(env).live ? "production" : "sandbox";
}

export function collection(kind, env = process.env) {
  return "marketing_" + scope(env) + "_" + kind;
}

const defaults = {
  enabled: false,
  paused: false,
  daily: 50,
  monthly: 1000,
  prospects: 10,
  articles: 2,
  city: "",
  focus: "",
  targetingVersion: 2,
  domains: "",
  expansion: false,
  reinvest: 5,
  revision: 0,
  v: 0,
};

function id(env) {
  return "marketing-" + scope(env);
}

function withTargeting(settings) {
  if (settings.targetingVersion) return settings;
  const pilot = settings.city === "Sevilla" && settings.focus === "B2 First";
  return { ...settings, ...(pilot ? { city: "", focus: "" } : {}), targetingVersion: 2 };
}

export async function control(env = process.env) {
  return withTargeting((await store().get("settings", id(env))) || { ...defaults, _id: id(env) });
}

export function periods(now) {
  const day = dayKey(now);
  const monday = new Date(day + "T00:00:00Z");
  const weekday = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - weekday + 1);
  return { day, month: day.slice(0, 7), week: monday.toISOString().slice(0, 10), weekday };
}

export function counters(settings, now) {
  const { day, month, week } = periods(now);
  const old = settings.usage || {};
  return {
    day,
    month,
    week,
    today: old.day === day ? old.today : 0,
    spent: old.month === month ? old.spent : 0,
    articles: old.week === week ? old.articles : 0,
    prospects: old.day === day ? old.prospects : 0,
  };
}

export async function configure(actor, input, env = process.env, now = Date.now()) {
  const configId = id(env);
  await store().insertMissing("settings", [{ ...defaults, _id: configId, v: 1 }]);
  return update("settings", configId, (current) => {
    // A stop request always wins, even from a stale tab. Ledger activity does not stale the form.
    const stop = input.action === "toggle" && input.enabled === false;
    const pause = input.action === "pause" && input.paused === true;
    check(
      stop || pause || input.revision === current.revision,
      "Recarga el panel de marketing.",
      409,
    );
    const next = {
      ...withTargeting(current),
      updated: now,
      actor: actor._id,
      revision: current.revision + 1,
    };
    if (input.action === "toggle") {
      check(typeof input.enabled === "boolean");
      const ready = connections(env);
      if (input.enabled) {
        check(ready.cron && (current.paused || ready.ai), "Falta la conexión de producción.", 409);
        next.started = now;
      }
      next.enabled = input.enabled;
    } else if (input.action === "pause") {
      check(typeof input.paused === "boolean");
      next.paused = input.paused;
    } else {
      check(input.action === "preferences" && typeof input.expansion === "boolean");
      const domains = line(input.domains, 450)
        .toLowerCase()
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      check(domains.length <= 10 && domains.every((d) => /^(?:[a-z0-9-]+\.)+[a-z]{2,30}$/.test(d)));
      Object.assign(next, {
        city: line(input.city, 70),
        focus: line(input.focus, 120),
        daily: number(input.daily, 1000),
        monthly: number(input.monthly, 1000),
        prospects: number(input.prospects, 10),
        articles: number(input.articles, 2),
        expansion: input.expansion,
        reinvest: number(input.reinvest, 100),
        domains: domains.join(","),
      });
      check(next.daily <= next.monthly);
    }
    return next;
  });
}

export function assertActive(settings, env, ai = false) {
  const ready = connections(env);
  check(settings.enabled && ready.live, "Marketing en pausa.", 409);
  if (ai) check(!settings.paused && ready.ai, "IA en pausa o sin conectar.", 409);
}

// The ledger is in integer microdollars. Reserve using the same CAS as the launch switch.
// A lost response or process crash keeps its reservation until the period expires.
export async function reserve(kind, env, now) {
  const token = randomUUID();
  const search = kind === "research" || kind === "profiles";
  const cost = search ? 330000 : 20000;
  const saved = await update("settings", id(env), (current) => {
    assertActive(current, env, true);
    const usage = counters(current, now);
    check(
      usage.today + cost <= current.daily * 10000 && usage.spent + cost <= current.monthly * 10000,
      "Presupuesto insuficiente para reservar esta solicitud.",
      409,
    );
    let count = 0;
    if (kind === "article") {
      check(usage.articles < current.articles, "Límite semanal de artículos alcanzado.", 409);
      usage.articles++;
    }
    if (search) {
      count = Math.min(kind === "profiles" ? 3 : 10, current.prospects - usage.prospects);
      check(count > 0, "Límite diario de centros alcanzado.", 409);
      usage.prospects += count;
    }
    usage.today += cost;
    usage.spent += cost;
    const holds = (current.holds || []).filter((h) => h.month === usage.month);
    const positions = { ...current.positions };
    const position = positions[kind] ?? 0;
    if (["article", "social", "research", "profiles"].includes(kind))
      positions[kind] = position + 1;
    holds.push({ token, cost, count, day: usage.day, month: usage.month, kind, position });
    return { ...current, usage, holds, positions };
  });
  return saved.holds.find((h) => h.token === token);
}

export async function settle(hold, cost, found, env) {
  await update(
    "settings",
    id(env),
    (current) => {
      const holds = current.holds.filter((h) => h.token !== hold.token);
      if (holds.length === current.holds.length) return null;
      const usage = { ...current.usage };
      if (usage.month === hold.month) usage.spent += cost - hold.cost;
      if (usage.day === hold.day) {
        usage.today += cost - hold.cost;
        usage.prospects += found - hold.count;
      }
      return { ...current, holds, usage, paused: current.paused || cost > hold.cost };
    },
    10,
  );
}
