import { hosted, productionDeployment, providerDomain } from "../deployment.js";
import { store } from "../db.js";
import { can } from "../admin/definitions.js";
import { RequestError } from "../request-error.js";
import { mailReady } from "../mail.js";
import {
  completePriceIds,
  configurationId,
  live,
  prepareStripe,
  usesPriceIds,
} from "./stripe-setup.js";

function mode() {
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ? "test" : "live";
}

// Allow signed renewals and the customer portal independently of new sales.
export function stripeAvailable() {
  const config = process.env;
  if (config.POLITEST_DEMO === "1" || config.POLITEST_DISABLE_EXTERNAL === "1") return false;
  if (mode() === "test") return true;
  if (!live() || !URL.canParse(config.NEXT_PUBLIC_SITE_URL)) return false;
  const origin = new URL(config.NEXT_PUBLIC_SITE_URL);
  return (
    config.NODE_ENV === "production" &&
    origin.protocol === "https:" &&
    origin.origin + "/" === origin.href &&
    !providerDomain(origin.hostname) &&
    (!hosted(config) || productionDeployment(config))
  );
}

export function billingReady() {
  const config = process.env;
  if (!stripeAvailable() || !mailReady() || (live() && config.POLITEST_LIVE !== "yes"))
    return false;
  if (usesPriceIds()) {
    return Boolean(
      completePriceIds() &&
      (config.STRIPE_WEBHOOK_SECRET ||
        (config.AUTH_SECRET?.length >= 32 && config.NEXT_PUBLIC_SITE_URL?.startsWith("https://"))),
    );
  }
  return Boolean(
    config.STRIPE_PRICE_ID &&
    config.STRIPE_PRODUCT_ID &&
    config.STRIPE_WEBHOOK_SECRET &&
    config.STRIPE_PORTAL_CONFIGURATION,
  );
}

export async function paymentSettings() {
  const current = mode();
  const row = await store().get("settings", "payments-" + current);
  const configured = usesPriceIds()
    ? row?.configuration === configurationId()
    : !row?.configuration;
  return {
    enabled: row?.enabled === true && configured,
    version: row?.v ?? 0,
    mode: current,
    ready: billingReady(),
  };
}

export async function savePayments(actor, input, stripe = undefined) {
  if (!can(actor, "settings")) throw new RequestError("Acceso restringido.", 403);
  const { enabled, version } = input;
  if (typeof enabled !== "boolean" || !Number.isSafeInteger(version) || version < 0)
    throw new RequestError("Revisa la configuración de pagos.", 422);
  if (input.mode !== mode() || (await paymentSettings()).version !== version)
    throw new RequestError("El entorno de pago ha cambiado. Recarga la página.", 409);
  if (enabled && (!billingReady() || input.confirmed !== true))
    throw new RequestError("Los pagos aún no están disponibles.", 409);
  if (enabled && usesPriceIds()) await prepareStripe(stripe);
  const saved = await store().save(
    "settings",
    {
      _id: "payments-" + mode(),
      enabled,
      configuration: enabled && usesPriceIds() ? configurationId() : null,
      updated: Date.now(),
      updatedBy: actor._id,
    },
    version,
  );
  return { enabled, version: saved.v };
}
