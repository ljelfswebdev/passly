import { store, conflict } from "../db.js";
import { hasBillingActivity, tierOverride } from "../billing/access.js";
import { RequestError } from "../request-error.js";
import { can } from "./definitions.js";

export async function setStudentTier(actor, { id, tier, version, confirmBilling }) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
    !["auto", "free", "plus", "juniors", "teacher"].includes(tier) ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new RequestError("Revisa el alumno y el plan.", 422);

  const db = store();
  const student = await db.get("users", id);
  if (!student || !student.active || student.role !== "student" || id === actor._id)
    throw new RequestError("Elige una cuenta de alumno activa.", 404);
  if (student.v !== version) conflict();
  const from = tierOverride(student);
  if (from === tier) return { tier, version };
  if (tier === "free" && hasBillingActivity(student) && confirmBilling !== true)
    throw new RequestError("Confirma que los pagos seguirán sin cambios.", 409);

  // Save the change and its attribution atomically. Preserve the session version
  // so the next request from an already signed-in student gets their new tier.
  if (tier === "auto") delete student.tierOverride;
  else student.tierOverride = tier;
  student.tierChange = { from, to: tier, actor: actor._id, at: Date.now() };
  const saved = await db.save("users", student, version);
  return { tier, version: saved.v };
}
