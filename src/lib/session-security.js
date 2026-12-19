import { securityAlert } from "./security-alerts.js";
import { randomUUID } from "node:crypto";
import { store } from "./db.js";
import { RequestError } from "./request-error.js";

const minute = 60_000;
export const staffIdle = 20 * minute;
export const recentWindow = 10 * minute;

export function liveSession(row, user, now = Date.now()) {
  return Boolean(
    user?.active &&
    row?.owner === user._id &&
    row.expireAt > now &&
    row.version === user.version &&
    (user.role === "student" || row.lastActive > now - staffIdle),
  );
}

export async function refreshStaff(row, now = Date.now()) {
  if (row.user.role === "student" || row.lastActive > now - minute) return;
  await store().touchSession(row._id, now);
}

export function requireRecent(user, authenticatedAt) {
  if (!user || user.role === "student") throw new RequestError("Acceso restringido.", 403);
  if (!(authenticatedAt > Date.now() - recentWindow))
    throw new RequestError("Confirma tu contraseña para continuar.", 428);
}

export async function devices(user, current) {
  const rows = await store().list("sessions", { owner: user._id }, "created", 0);
  return rows
    .filter((row) => liveSession(row, user) && row.device)
    .map((row) => ({
      id: row.device,
      current: row.device === current,
      created: row.created,
      expires: Number(row.expireAt),
    }));
}

export async function revokeDevice(user, id) {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
    throw new RequestError("Sesión no válida.");
  await store().remove("sessions", { owner: user._id, device: id });
}

// Audit identifiers are random internal IDs. Never record request bodies,
// query strings, IP addresses, credentials, names, PINs or email addresses.
export async function securityEvent(event, actor, status, target) {
  const created = Date.now();
  const entry = {
    _id: randomUUID(),
    event,
    actor: actor?._id || null,
    status,
    created,
    ...(typeof target === "string" && /^[a-f0-9-]{36}$/.test(target) ? { target } : {}),
    expireAt: new Date(created + 90 * 86400000),
  };
  try {
    await store().save("securityEvents", entry);
  } catch {
    console.error("Passly · security_audit_failed");
  }
  if (status === 200) await securityAlert(event);
  if (status >= 400 || /role|tier|backup|payments|export|delete/.test(event))
    console.warn(JSON.stringify({ event, status, category: "security" }));
}
