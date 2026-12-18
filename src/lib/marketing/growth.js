import { randomUUID } from "node:crypto";
import { store } from "../db.js";
import { collection, check, number, line, text } from "./control.js";
import { record } from "./records.js";

const reserved = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "accounts",
  "explore",
  "direct",
  "about",
  "tv",
  "developer",
  "legal",
  "directory",
  "share",
  "instagram",
]);

export function profileHandle(link) {
  if (typeof link !== "string" || !URL.canParse(link)) return "";
  const url = new URL(link);
  if (
    url.protocol !== "https:" ||
    !["instagram.com", "www.instagram.com"].includes(url.host) ||
    url.username ||
    url.password
  )
    return "";
  const match = /^\/([\w.]{1,30})\/?$/.exec(url.pathname);
  const handle = match?.[1].toLowerCase();
  if (!handle || reserved.has(handle) || handle.endsWith(".") || handle.includes("..")) return "";
  return handle;
}

function profile(handle, city, category, notes, now) {
  return {
    _id: handle.replaceAll(".", "-d").replaceAll("_", "-u"),
    handle,
    city,
    category,
    notes,
    url: "https://www.instagram.com/" + handle + "/",
    stage: "review",
    created: now,
    updated: now,
    v: 1,
  };
}

const categories = ["academy", "teacher", "creator"];
export async function collectProfiles(answer, sources, env, now, limit) {
  const links = new Set(sources.map((source) => profileHandle(source.url)).filter(Boolean));
  const found = new Map();
  for (const row of answer.split("\n")) {
    const [link, city, category, notes, pitch, summary] = row.split("|").map((s) => s.trim());
    const handle = profileHandle(link);
    if (
      !links.has(handle) ||
      !categories.includes(category) ||
      !city ||
      !notes ||
      !pitch ||
      !summary
    )
      continue;
    if (
      city.length > 70 ||
      notes.length > 300 ||
      pitch.length > 800 ||
      summary.length > 500 ||
      /@|https?:|\d{7}/i.test([city, notes, pitch, summary].join(" "))
    )
      continue;
    found.set(handle, {
      ...profile(handle, city, category, notes, now),
      pitch,
      summary,
      source: "search",
      approved: false,
    });
    if (found.size >= limit) break;
  }
  if (!found.size) return 0;
  return store().insertMissing(collection("profiles", env), [...found.values()]);
}

export async function manageProfile(input, env, now) {
  const name = collection("profiles", env);
  if (!input.id) {
    const handle = profileHandle(line(input.url, 250, true));
    check(handle && categories.includes(input.category), "Revisa el perfil público de Instagram.");
    const doc = profile(
      handle,
      line(input.city, 70, true),
      input.category,
      line(input.notes, 300),
      now,
    );
    await store().save(name, { ...doc, source: "manual" }, 0);
    return { ok: true };
  }
  const doc = await record(
    "profiles",
    input.id,
    env,
    number(input.version, Number.MAX_SAFE_INTEGER, 1),
  );
  check(["review", "shortlist", "followed", "skip"].includes(input.stage));
  await store().save(name, { ...doc, stage: input.stage, updated: now }, doc.v);
  return { ok: true };
}

export async function growthContext(input, env) {
  if (input.kind === "pitch") {
    const account = await record(
      "profiles",
      input.id,
      env,
      number(input.version, Number.MAX_SAFE_INTEGER, 1),
    );
    check(account.stage !== "skip");
    return { account, context: { city: account.city, category: account.category } };
  }
  const question = line(input.brief, 450, true);
  check(
    !/@|https?:|\d[\d ()+.-]{5,}\d/i.test(question),
    "Retira los datos personales de la consulta.",
  );
  const context = { question };
  let comment;
  if (input.comment) {
    comment = await record("comments", input.comment, env);
    const doc = await record("drafts", comment.post, env);
    check(doc.kind === "social" && doc.publishedId && !comment.closed);
    context.exercise = {
      card: doc.card,
      options: doc.options,
      answer: doc.answer,
      explanation: doc.explanation,
    };
  }
  return { comment, context };
}

export async function saveGrowthCopy(target, draft, env, now) {
  const summary = line(draft.summary, 500, true);
  const body = text(draft.body, 800, true);
  if (target.account) {
    const doc = target.account;
    await store().save(
      collection("profiles", env),
      { ...doc, pitch: body, summary, approved: false, updated: now },
      doc.v,
    );
  } else {
    const doc = target.comment;
    await store().save(
      collection("comments", env),
      {
        _id: randomUUID(),
        created: now,
        closed: false,
        ...doc,
        question: doc?.question || target.context.question,
        body,
        summary,
        approved: false,
        updated: now,
      },
      doc?.v || 0,
    );
  }
  return { ok: true };
}

export async function reviewGrowth(input, env, now) {
  const { group, decision } = input;
  check(["profiles", "comments"].includes(group));
  const doc = await record(group, input.id, env, number(input.version, Number.MAX_SAFE_INTEGER, 1));
  check(!doc.closed && doc.stage !== "skip");
  const field = group === "profiles" ? "pitch" : "body";
  if (decision === "approve") {
    check(doc[field] && !doc.approved);
    doc.approved = true;
  } else if (decision === "edit") {
    doc[field] = text(input.body, 800, true);
    doc.summary = "";
    doc.approved = false;
  } else {
    check(decision === "close" && group === "comments");
    doc.closed = true;
    delete doc.question;
    delete doc.body;
    delete doc.summary;
  }
  await store().save(collection(group, env), { ...doc, updated: now }, doc.v);
  return { ok: true };
}
