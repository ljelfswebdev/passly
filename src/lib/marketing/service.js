import { authorize } from "../admin/catalogue.js";
import { store } from "../db.js";
import { priceList } from "../billing/prices.js";
import { generate } from "./assistant.js";
import { instagram } from "./instagram.js";
import {
  assertActive,
  check,
  collection,
  configure,
  connections,
  control,
  counters,
  periods,
} from "./control.js";
import { canContact, results, review, saveDraft, saveLead, savePartner } from "./records.js";

export function schedule(settings, now) {
  const { day, weekday } = periods(now);
  const firstDay = day === periods(settings.started).day;
  if (settings.paused) return ["report"];
  const work = [];
  if (settings.prospects && (weekday === 1 || firstDay || (settings.expansion && weekday === 4)))
    work.push("research");
  if (weekday === 1 || weekday === 4) work.push("email");
  if (
    (weekday === 3 || (weekday === 5 && settings.articles > 1)) &&
    counters(settings, now).articles < settings.articles
  )
    work.push("article");
  if (firstDay || weekday === 3 || (settings.expansion && weekday === 2)) work.push("social");
  if (weekday === 5) work.push("report");
  return work;
}

export async function dashboard(user, env = process.env, now = Date.now()) {
  authorize(user, "settings");
  const [settings, leads, drafts, runs, stats, pricing] = await Promise.all([
    control(env),
    store().list(collection("leads", env), {}, "updated", 0),
    store().list(
      collection("drafts", env),
      {
        state: {
          $in: ["draft", "approved", "sending", "uncertain", "blog", "sent", "posting", "posted"],
        },
      },
      "updated",
      0,
      { ticket: 0, expires: 0 },
    ),
    store().list(collection("runs", env), {}, "created", 14),
    results(env, now),
    priceList(),
  ]);
  const { actor, holds, ...config } = settings;
  return {
    config,
    leads,
    drafts,
    runs,
    stats,
    ready: connections(env),
    usage: counters(settings, now),
    today: periods(now).day,
    codes: pricing.codes.map(({ code, active }) => ({ code, active })),
    pending: (holds || []).filter((h) => h.month === periods(now).month).length,
  };
}

async function followUp(env, now, fetcher) {
  const leads = await store().list(collection("leads", env), {}, "updated", 0);
  const today = periods(now).day;
  const due = leads
    .filter((l) => canContact(l) && l.next && l.next <= today && l.stage !== "won")
    .sort((a, b) => a.next.localeCompare(b.next));
  for (const lead of due) {
    // At most one draft per follow-up date. Never send from a scheduled task.
    const previous = await store().list(
      collection("drafts", env),
      { lead: lead._id },
      "created",
      0,
    );
    if (
      previous.some(
        (d) =>
          ["draft", "approved", "sending", "uncertain"].includes(d.state) ||
          periods(d.created).day >= lead.next,
      )
    )
      continue;
    return generate(
      { kind: "email", lead: lead._id, brief: "Seguimiento de una solicitud de información." },
      env,
      now,
      fetcher,
    );
  }
  return { skipped: true };
}

export async function runDaily(env = process.env, now = Date.now(), fetcher = fetch) {
  if (!connections(env).live) return { state: "off" };
  const settings = await control(env);
  if (!settings.enabled) return { state: "off" };
  const runs = collection("runs", env);
  const day = periods(now).day;
  const row = { _id: day, created: now, state: "running", tasks: [], v: 1 };
  if (!(await store().insertMissing(runs, [row]))) return { state: "duplicate" };
  for (const kind of schedule(settings, now)) {
    const current = await control(env);
    if (!current.enabled) break;
    if (kind !== "report" && current.paused) continue;
    try {
      let result;
      if (kind === "report") {
        const { gross, buyers } = await results(env, now);
        const [leads, items] = await Promise.all([
          store().list(collection("leads", env), {}, "updated", 0),
          store().list(collection("drafts", env), {}, "created", 0, { created: 1, kind: 1 }),
        ]);
        const recent = (item) => item.created > now - 7 * 86400000 && item.created <= now;
        result = {
          gross,
          buyers,
          added: leads.filter(recent).length,
          prepared: items.filter(recent).length,
          won: leads.filter((l) => l.stage === "won").length,
          due: leads.filter((l) => l.next && l.next <= day && canContact(l)).length,
        };
      } else if (kind === "email") {
        result = await followUp(env, now, fetcher);
      } else {
        result = await generate({ kind, brief: day }, env, now, fetcher);
      }
      row.tasks.push({ kind, ...result });
    } catch (error) {
      row.tasks.push({
        kind,
        error: error.name === "RequestError" ? error.message : "Error de marketing.",
      });
    }
  }
  row.state = row.tasks.some((t) => t.error) ? "attention" : "done";
  await store().save(runs, row, 1);
  return { state: row.state };
}

export async function command(user, input, env = process.env, now = Date.now()) {
  authorize(user, "settings");
  switch (input.action) {
    case "preferences":
    case "toggle":
    case "pause":
      await configure(user, input, env, now);
      return { ok: true };
    case "lead":
      return saveLead(input, env, now);
    case "partner":
      return savePartner(input, env, now);
    case "draft":
      return saveDraft({ ...input, origin: "manual" }, env, now);
    case "generate":
      return generate(input, env, now);
    case "instagram":
      return instagram(user, input, env, now);
    case "run":
      assertActive(await control(env), env);
      return runDaily(env, now);
    default:
      check(["approve", "archive", "blog", "compose", "send"].includes(input.action));
      return review(user, input, env, now);
  }
}
