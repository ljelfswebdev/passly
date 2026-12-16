import { cache } from "react";
import { cookies } from "next/headers.js";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { can } from "./admin/definitions.js";
import { store, conflict } from "./db.js";
import { RequestError } from "./request-error.js";

export const trialCookie = "passly_trial";
const hours = 8;
const digest = (code) => createHash("sha256").update(code).digest("hex");

export const trialSettings = cache(async () => {
  return (
    (await store().get("settings", "trial")) ?? {
      _id: "trial",
      v: 0,
      limited: false,
      invitations: [],
    }
  );
});

export function trialView(row) {
  return {
    limited: row.limited,
    version: row.v,
    invitations: row.invitations.map(({ id, created }) => ({ id, created })),
  };
}

export async function editTrial(actor, input) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const row = await trialSettings();
  if (row.v !== input.version) conflict();
  let code;
  const invitations = row.invitations.slice();
  let limited = row.limited;
  switch (input.operation) {
    case "issue":
      if (invitations.length >= 50)
        throw new RequestError("Revoca una invitación antes de crear otra.", 409);
      code = randomBytes(18).toString("base64url");
      invitations.push({
        id: randomBytes(6).toString("hex"),
        hash: digest(code),
        created: Date.now(),
      });
      limited = true;
      break;
    case "revoke": {
      const index = invitations.findIndex((entry) => entry.id === input.id);
      if (index === -1) conflict();
      invitations.splice(index, 1);
      break;
    }
    case "open":
      if (input.confirmed !== true)
        throw new RequestError("Confirma la apertura del servicio.", 422);
      invitations.length = 0;
      limited = false;
      break;
    default:
      throw new RequestError("Acción desconocida.", 422);
  }
  const saved = await store().save(
    "settings",
    {
      _id: "trial",
      limited,
      invitations,
      updated: Date.now(),
      updatedBy: actor._id,
    },
    row.v,
  );
  return { ...trialView(saved), code };
}

function signature(entry, until) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET missing");
  return createHmac("sha256", secret)
    .update(["trial", entry.id, entry.hash, until].join("."))
    .digest("hex");
}

export function issueTrialSession(row, { code, adult }, now = Date.now()) {
  if (adult !== "yes" || typeof code !== "string" || code.length > 64)
    throw new RequestError("Comprueba la invitación y confirma los requisitos.", 422);
  const hash = digest(code.trim());
  const entry = row.invitations.find((item) => item.hash === hash);
  if (!entry || !row.limited) throw new RequestError("Invitación no válida o revocada.", 403);
  const until = now + hours * 3600000;
  return [entry.id, until, signature(entry, until)].join(".");
}

export function permittedTrial(row, token, now = Date.now()) {
  if (!row.limited) return true;
  if (typeof token !== "string" || !/^\w{12}\.\d{13}\.[0-9a-f]{64}$/.test(token)) return false;
  const [id, until, mac] = token.split(".");
  const entry = row.invitations.find((item) => item.id === id);
  return (
    !!entry &&
    Number(until) > now &&
    timingSafeEqual(Buffer.from(signature(entry, until)), Buffer.from(mac))
  );
}

export const trialAllowed = cache(async () => {
  const row = await trialSettings();
  return !row.limited || permittedTrial(row, (await cookies()).get(trialCookie)?.value);
});

export async function requireTrial() {
  if (!(await trialAllowed()))
    throw new RequestError("Necesitas una invitación para esta prueba.", 428);
}

export async function enterTrial(input) {
  const value = issueTrialSession(await trialSettings(), input);
  const jar = await cookies();
  // An expired invitation can leave old study, account and class cookies on a shared tablet.
  for (const { name } of jar.getAll()) {
    if (
      name === "politest_session" ||
      name === "politest_guest" ||
      name.startsWith("passly_class_")
    ) {
      jar.delete(name);
    }
  }
  jar.set(trialCookie, value, {
    httpOnly: true,
    secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: hours * 3600,
  });
}
