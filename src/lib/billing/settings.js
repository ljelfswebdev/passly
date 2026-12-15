import { store } from "../db.js";
import { can } from "../admin/definitions.js";
import { RequestError } from "../request-error.js";
import { mailReady } from "../mail.js";

// Local Stripe tests and the live site can share a database without sharing a switch.
function mode() {
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ? "test" : "live";
}

export function billingReady() {
  const config = process.env;
  if (config.POLITEST_DEMO === "1") return false;
  const origin = new URL(config.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  return Boolean(
    config.STRIPE_PRICE_ID &&
    config.STRIPE_PRODUCT_ID &&
    config.STRIPE_WEBHOOK_SECRET &&
    config.STRIPE_PORTAL_CONFIGURATION &&
    mailReady() &&
    (mode() === "test" ||
      (config.STRIPE_SECRET_KEY?.startsWith("sk_live_") &&
        config.POLITEST_LIVE === "yes" &&
        config.NODE_ENV === "production" &&
        origin.protocol === "https:" &&
        !origin.hostname.endsWith(".vercel.app"))),
  );
}

export async function paymentSettings() {
  const current = mode();
  const row = await store().get("settings", "payments-" + current);
  return {
    enabled: row?.enabled === true,
    version: row?.v ?? 0,
    mode: current,
    ready: billingReady(),
  };
}

export async function savePayments(actor, input) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const { enabled, version } = input;
  if (typeof enabled !== "boolean" || !Number.isSafeInteger(version) || version < 0)
    throw new RequestError("Revisa la configuración de pagos.", 422);
  if (input.mode !== mode())
    throw new RequestError("El entorno de pago ha cambiado. Recarga la página.", 409);
  if (enabled && (!billingReady() || input.confirmed !== true))
    throw new RequestError("Los pagos aún no están disponibles.", 409);
  const saved = await store().save(
    "settings",
    {
      _id: "payments-" + mode(),
      enabled,
      updated: Date.now(),
      updatedBy: actor._id,
    },
    version,
  );
  return { enabled, version: saved.v };
}
