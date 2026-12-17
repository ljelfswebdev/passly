import { createHash } from "node:crypto";
import { store, conflict, update } from "./db.js";
import { RequestError } from "./request-error.js";
import { siteDocument } from "./admin/site.js";
import { can } from "./admin/definitions.js";
import { validInbox } from "./admin/structure.js";
import { deliver, deliverContact } from "./mail.js";
import { getAdminPath } from "./admin-path.js";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export const formRevision = (form) =>
  createHash("sha256").update(JSON.stringify(form)).digest("hex");
const fail = (label) => {
  throw new RequestError("Revisa el campo · " + label, 422);
};

export function validateAnswers(form, values) {
  if (
    !values ||
    typeof values !== "object" ||
    Array.isArray(values) ||
    Object.keys(values).some((k) => !form.fields.some((f) => f.id === k))
  )
    fail(form.name);
  return form.fields.map(({ id, type, label, required, options }) => {
    const raw = Object.hasOwn(values, id) ? values[id] : undefined;
    let value;
    if (type === "checkbox" || type === "consent") {
      if (raw !== undefined && typeof raw !== "boolean") fail(label);
      if ((required || type === "consent") && raw !== true) fail(label);
      value = raw === true;
    } else {
      if (raw !== undefined && typeof raw !== "string") fail(label);
      value = (raw ?? "").trim();
      if (
        (required && !value) ||
        value.length > (type === "textarea" ? 4000 : 300) ||
        value.includes("\0")
      )
        fail(label);
      if (value && type === "email" && !validInbox(value)) fail(label);
      if (value && ["radio", "select"].includes(type) && !options.includes(value)) fail(label);
    }
    return { id, label, type, value };
  });
}
async function notify(row, site, customSend) {
  const send = customSend ?? (row.formId === site.fields.forms.contact ? deliverContact : deliver);
  const recipient =
    site.formRecipients?.[row.formId] ||
    process.env.FORM_NOTIFICATION_EMAIL ||
    process.env.CONTACT_RECIPIENT_EMAIL;
  let sent = false;
  try {
    const base = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").origin;
    const link = base + "/" + getAdminPath() + "/envios/" + row._id;
    if (validInbox(recipient))
      sent = await send({
        to: recipient,
        subject: "Nueva consulta · " + row.name.replace(/[\r\n]/g, " "),
        text:
          "Se ha recibido un nuevo envío de " +
          row.name +
          ".\n\nAbre el panel para leerlo y responder.\n" +
          link,
      });
  } catch {
    /* The stored enquiry remains available even when the provider fails. */
  }
  // A staff member may have opened and marked this message while delivery was in flight.
  return update("submissions", row._id, (current) => {
    if (current.delivery !== "pending" || current.notificationStarted !== row.notificationStarted)
      return;
    return { ...current, delivery: sent ? "sent" : "failed", notifiedAt: Date.now() };
  });
}
export function canRetryNotification(row) {
  return (
    row.delivery === "failed" ||
    (row.delivery === "pending" && Date.now() - row.notificationStarted > 120000)
  );
}
export async function submitForm(body, send) {
  const site = await siteDocument();
  const form = site.fields.forms?.items.find((f) => f.id === body.form && f.active);
  if (!form) throw new RequestError("Formulario no disponible.", 404);
  if (typeof body.id !== "string" || !uuid.test(body.id) || body.website)
    throw new RequestError("Solicitud no válida.");
  const revision = formRevision(form);
  if (revision !== body.revision)
    throw new RequestError("El formulario ha cambiado. Recarga la página antes de enviar.", 409);
  const answers = validateAnswers(form, body.values);
  const db = store();
  const created = Date.now();
  const expireAt = new Date(created);
  expireAt.setUTCFullYear(expireAt.getUTCFullYear() + 1);
  let row;
  try {
    row = await db.save("submissions", {
      _id: body.id,
      created,
      expireAt,
      formId: form.id,
      name: form.name,
      revision,
      siteVersion: site.v,
      notice: form.notice,
      answers,
      read: false,
      delivery: "pending",
      notificationStarted: created,
    });
  } catch (e) {
    if (e.status !== 409) throw e;
    const prior = await db.get("submissions", body.id);
    if (prior?.revision !== revision || JSON.stringify(prior.answers) !== JSON.stringify(answers))
      conflict();
    return { ok: true };
  }
  // A provider or status-write failure must never prompt a second submission.
  await notify(row, site, send).catch(() => false);
  return { ok: true };
}
export async function manageSubmission(user, { id, action, version }, send) {
  if (!can(user, "settings")) throw new RequestError("Acceso restringido.", 403);
  if (typeof id !== "string" || !uuid.test(id))
    throw new RequestError("Registro desconocido.", 404);
  const db = store();
  const row = await db.get("submissions", id);
  if (!row) throw new RequestError("Registro desconocido.", 404);
  if (row.v !== version) conflict();
  if (action === "read" || action === "unread") {
    await db.save("submissions", { ...row, read: action === "read" }, version);
  } else if (action === "retry" && canRetryNotification(row)) {
    const site = await siteDocument();
    if (!site.fields.forms.items.some((f) => f.id === row.formId))
      throw new RequestError("Formulario no disponible.", 404);
    const sending = await db.save(
      "submissions",
      { ...row, delivery: "pending", notificationStarted: Date.now() },
      version,
    );
    await notify(sending, site, send);
  } else throw new RequestError("Acción no válida.");
  return { ok: true };
}
