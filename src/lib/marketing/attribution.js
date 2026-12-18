import { createHmac } from "node:crypto";
import { store, update } from "../db.js";
import { collection, control, connections } from "./control.js";

function buyerKey(owner, env) {
  return createHmac("sha256", env.AUTH_SECRET)
    .update("ig-registration:" + owner)
    .digest("hex");
}

async function validCampaign(code, env) {
  if (!connections(env).live || typeof code !== "string" || !/^(bio|[a-f0-9-]{36})$/.test(code))
    return false;
  if (!(await control(env)).enabled) return false;
  if (code === "bio") return true;
  const draft = await store().get(collection("drafts", env), code);
  return draft?.kind === "social" && Boolean(draft.publishedId);
}

// Only count requests for known shared links. Never store request headers or identifiers.
export async function visitLink(code, env = process.env) {
  if (!(await validCampaign(code, env))) return false;
  const name = collection("visits", env);
  await store().insertMissing(name, [{ _id: code, hits: 0, v: 1 }]);
  await update(name, code, (doc) => ({ ...doc, hits: doc.hits + 1 }), 10);
  return true;
}

export async function registration(code, owner, env = process.env) {
  if (!(await validCampaign(code, env))) return;
  await store().insertMissing(collection("registrations", env), [
    { _id: buyerKey(owner, env), code, created: Date.now(), v: 1 },
  ]);
}

export async function attribution(env) {
  const [visits, registrations] = await Promise.all([
    store().list(collection("visits", env), {}, "hits", 0),
    store().list(collection("registrations", env), {}, "created", 0),
  ]);
  const rows = new Map();
  function row(code) {
    if (!rows.has(code)) rows.set(code, { code, hits: 0, signups: 0, buyers: 0 });
    return rows.get(code);
  }
  row("bio");
  for (const visit of visits) row(visit._id).hits = visit.hits;
  if (registrations.length) {
    const payments = await store().list("receipts", { live: true, currency: "eur" }, "created", 0, {
      owner: 1,
      amount: 1,
    });
    const buyers = new Set(
      payments.filter((p) => p.amount > 0 && p.owner).map((p) => buyerKey(p.owner, env)),
    );
    for (const entry of registrations) {
      row(entry.code).signups++;
      if (buyers.has(entry._id)) row(entry.code).buyers++;
    }
  }
  return [...rows.values()];
}
