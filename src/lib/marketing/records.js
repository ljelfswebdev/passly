import { randomUUID, createHash } from "node:crypto";
import { conflict, store } from "../db.js";
import { savePost } from "../blog/posts.js";
import { slugify } from "../blog/shared.js";
import { deliver } from "../mail.js";
import { priceList } from "../billing/prices.js";
import { sameArtwork } from "./originals.js";
import { blogExam, scenes } from "./targeting.js";
import {
  assertActive,
  check,
  collection,
  connections,
  control,
  line,
  number,
  periods,
  text,
} from "./control.js";

export const kinds = ["email", "social", "article", "template"];
export const stages = ["research", "interested", "demo", "pilot", "won", "closed", "blocked"];

export function website(value) {
  const raw = line(value, 500, true);
  check(URL.canParse(raw));
  const url = new URL(raw);
  check(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^(?:[a-z0-9-]+\.)+[a-z]{2,30}$/.test(url.hostname),
  );
  url.search = "";
  url.hash = "";
  return url.href;
}

export function leadKey(url) {
  const domain = new URL(url).hostname.replace(/^www\./, "");
  return createHash("sha256").update(domain).digest("hex");
}

export async function record(kind, id, env, version = undefined) {
  check(typeof id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(id));
  const doc = await store().get(collection(kind, env), id);
  check(doc, "Registro desconocido.", 404);
  if (version !== undefined && doc.v !== version) conflict();
  return doc;
}

export async function saveLead(input, env, now) {
  const url = website(input.url);
  const id = leadKey(url);
  const version = number(input.version, Number.MAX_SAFE_INTEGER);
  const old = version ? await record("leads", input.id, env, version) : null;
  check(!old || old._id === id, "El dominio del centro no puede cambiar.");
  const email = line(input.email, 200).toLowerCase();
  check(!email || /^[a-z0-9.+_'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email));
  const next = line(input.next, 10);
  check(
    !next ||
      (/^20\d\d-\d\d-\d\d$/.test(next) &&
        Number.isFinite(Date.parse(next)) &&
        new Date(next).toISOString().startsWith(next)),
  );
  const stage = input.stage;
  check(stages.includes(stage));
  const permission = stage === "blocked" ? "" : line(input.permission, 300);
  check(
    !old?.permission || old.email === email || permission !== old.permission,
    "Actualiza el permiso al cambiar de dirección.",
  );
  const lead = {
    _id: id,
    url,
    name: line(input.name, 110, true),
    city: line(input.city, 70, true),
    email,
    stage,
    next,
    permission,
    notes: text(input.notes, 1200),
    created: old?.created ?? now,
    updated: now,
    permittedAt:
      permission && email
        ? old?.email === email && old?.permission === permission
          ? old.permittedAt
          : now
        : null,
    source: old?.source || "manual",
  };
  check(!permission || email, "Añade el correo autorizado.");
  if (!old && (await store().get(collection("leads", env), id))) conflict();
  await store().save(collection("leads", env), lead, version);
  return { id };
}

export function canContact(lead) {
  return Boolean(
    lead?.email &&
    lead.permission &&
    lead.permittedAt &&
    !["closed", "blocked"].includes(lead.stage),
  );
}

function slideText(value, max) {
  const cleaned = line(value, max, true).normalize("NFC");
  check(
    /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}+=]+$/u.test(cleaned),
    "Usa texto sin emojis en las imágenes.",
  );
  return cleaned;
}

function socialFields(input, old) {
  const design = input.design ?? old?.design;
  if (!design) return { card: line(input.card, 160) };
  check(
    typeof design === "string" &&
      (design === "reel" || design === "quiz" || design === "fix" || Object.hasOwn(scenes, design)),
  );
  const focus = line(input.focus ?? old?.focus, 120);
  const slides = {
    design,
    focus,
    title: slideText(input.title, 40),
    card: slideText(input.card, 90),
    answer: slideText(input.answer, 80),
    explanation: slideText(input.explanation, 155),
  };
  if (design === "reel") {
    check(
      (slides.card.match(/_+/g) || []).length === 1 && slides.card.includes("___"),
      "Utiliza un solo hueco ___ en la pregunta del reel.",
    );
  }
  if (design === "quiz" || design === "reel") {
    const options = [input.a, input.b, input.c].map((value) => slideText(value, 22));
    check(
      new Set(options.map((s) => s.toLowerCase())).size === 3 && options.includes(slides.answer),
      "Escribe tres opciones distintas y copia la correcta en la respuesta.",
    );
    slides.options = options;
  }
  if (design === "fix") check(slides.card !== slides.answer, "Corrige la frase en la respuesta.");
  return slides;
}

export async function saveDraft(input, env, now) {
  const version = number(input.version, Number.MAX_SAFE_INTEGER);
  const old = version ? await record("drafts", input.id, env, version) : null;
  check(!old || (["draft", "approved"].includes(old.state) && old.kind === input.kind));
  check(kinds.includes(input.kind));
  const lead = input.kind === "email" ? await record("leads", input.lead, env) : null;
  check(!lead || canContact(lead), "Falta el permiso de contacto.", 409);
  const draft = {
    _id: old?._id || randomUUID(),
    kind: input.kind,
    title: line(input.title, input.kind === "social" ? 70 : 140, true),
    body: text(input.body, input.kind === "social" ? 2200 : 12000, true),
    summary: input.origin === "OpenAI" ? line(input.summary, 1000, true) : "",
    created: old?.created ?? now,
    updated: now,
    state: "draft",
    lead: lead?._id || "",
    leadVersion: lead?.v ?? 0,
    source: old?.source || input.origin || "manual",
    focus: old?.focus || (input.origin === "OpenAI" ? line(input.focus, 120) : ""),
    ...(input.kind === "social" ? socialFields(input, old) : {}),
    scheduled: old?.scheduled || (input.origin === "OpenAI" ? input.scheduled : null) || null,
  };
  if (draft.kind === "social") {
    if (old?.originals && sameArtwork(old, draft)) {
      draft.originals = old.originals;
      if (old.body === draft.body) draft.summary = old.summary;
    }
    check(
      (draft.body.match(/#[\p{L}\p{N}_]+/gu) || []).length <= 5,
      "Instagram admite hasta cinco hashtags.",
    );
  }
  await store().save(collection("drafts", env), draft, version);
  return { id: draft._id };
}

export async function review(actor, input, env, now, send = deliver) {
  const doc = await record(
    "drafts",
    input.id,
    env,
    number(input.version, Number.MAX_SAFE_INTEGER, 1),
  );
  const drafts = collection("drafts", env);
  const change = async (state, extra = {}) =>
    store().save(drafts, { ...doc, state, updated: now, reviewer: actor._id, ...extra }, doc.v);
  const action = input.action;
  if (action === "archive") {
    check(["draft", "approved", "sent", "uncertain", "blog", "posted"].includes(doc.state));
    await change("archived");
  } else if (action === "approve") {
    check(doc.state === "draft");
    await change("approved");
  } else if (action === "blog") {
    check(doc.kind === "article" && doc.state === "approved");
    const slug =
      (slugify(doc.title).slice(0, 70).replace(/-+$/, "") || "passly") + "-" + doc._id.slice(0, 8);
    const post = await savePost(
      actor,
      {
        _id: slug,
        version: 0,
        action: "draft",
        category: "examen",
        exam: blogExam(doc.focus),
        art: "notebook",
        title: doc.title,
        body: doc.body,
        excerpt: doc.body.slice(0, 240),
        author: "Passly",
      },
      now,
    );
    await change("blog", { post: post._id });
    return { post: post._id };
  } else {
    check(
      (action === "send" || action === "compose") &&
        doc.kind === "email" &&
        doc.state === "approved" &&
        input.confirmed === true,
    );
    assertActive(await control(env), env);
    const lead = await record("leads", doc.lead, env, doc.leadVersion);
    check(canContact(lead) && input.recipient === lead.email, "Falta el permiso de contacto.", 409);
    const denied = await store().list(
      collection("leads", env),
      { email: lead.email, stage: "blocked" },
      "created",
      1,
    );
    check(!denied.length, "Dirección bloqueada.", 409);
    const message = {
      to: lead.email,
      subject: doc.title,
      text: doc.body + "\n\nPara no recibir más mensajes, responde BAJA.",
    };
    if (action === "compose") {
      return { compose: message };
    }
    check(connections(env).mail, "Falta un remitente de producción.", 409);
    // Claim the exact approved version before delivery. Never retry an ambiguous send.
    const claimed = await change("sending");
    let sent = false;
    try {
      assertActive(await control(env), env);
      await record("leads", doc.lead, env, doc.leadVersion);
      sent = await send(message, env);
    } finally {
      await store().save(
        drafts,
        { ...claimed, state: sent ? "sent" : "uncertain", updated: now },
        claimed.v,
      );
    }
    check(sent, "Comprueba el envío en el proveedor.", 502);
  }
  return { ok: true };
}

export async function savePartner(input, env, now) {
  const code = line(input.code, 32, true);
  check(
    (await priceList()).codes.some((row) => row.code === code),
    "Código no válido.",
  );
  const version = number(input.version, Number.MAX_SAFE_INTEGER);
  const old = version ? await record("partners", code, env, version) : null;
  const partner = {
    _id: code,
    name: line(input.name, 100, true),
    rate: number(input.rate, 100),
    created: old?.created ?? now,
    updated: now,
  };
  await store().save(collection("partners", env), partner, version);
  return { ok: true };
}

export async function results(env, now) {
  const month = periods(now).month;
  const [partners, receipts] = await Promise.all([
    store().list(collection("partners", env)),
    store().list("receipts", { live: true, currency: "eur" }, "created", 0, {
      amount: 1,
      discount: 1,
      created: 1,
      owner: 1,
    }),
  ]);
  const rows = receipts.filter((r) => periods(r.created).month === month);
  function totals(items) {
    return {
      gross: items.reduce((total, row) => total + row.amount, 0),
      invoices: items.length,
      buyers: new Set(items.map((r) => r.owner)).size,
    };
  }
  return {
    ...totals(rows),
    partners: partners.map((p) => {
      const stats = totals(rows.filter((r) => r.discount === p._id));
      return { ...p, ...stats, commission: Math.round((stats.gross * p.rate) / 100) };
    }),
  };
}
