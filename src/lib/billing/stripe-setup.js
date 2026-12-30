import { createHash, hkdfSync } from "node:crypto";
import { CompactEncrypt, compactDecrypt } from "jose";
import { store } from "../db.js";
import { RequestError } from "../request-error.js";
import { matchesTerm, plans, terms, planAmount } from "./terms.js";
import { priceList } from "./prices.js";

export const stripeVersion = "2025-11-17.clover";
export const stripeEvents = [
  "checkout.session.completed",
  "checkout.session.expired",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
];

export function live() {
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") === true;
}

export function configuredPrice(plan, term) {
  return process.env[`STRIPE_PRICE_${plan.toUpperCase()}_${term.toUpperCase()}`];
}

const slots = plans.flatMap((plan) => terms.map((term) => ({ plan, term })));
const priceIds = () => slots.map(({ plan, term }) => configuredPrice(plan, term));

export function usesPriceIds() {
  return priceIds().some(Boolean);
}

export function completePriceIds() {
  const ids = priceIds();
  return ids.every((id) => /^price_[a-zA-Z0-9_]+$/.test(id)) && new Set(ids).size === ids.length;
}

const origin = () => new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").origin;
const setupId = () => (live() ? "live-" : "test-") + origin();
const digest = (value) => createHash("sha256").update(value).digest("hex");

// Bind activation to this environment. A new account, hostname or price mapping needs review.
export function configurationId() {
  return digest(
    JSON.stringify([
      setupId(),
      priceIds(),
      process.env.STRIPE_SECRET_KEY,
      process.env.STRIPE_PORTAL_CONFIGURATION,
      process.env.STRIPE_WEBHOOK_SECRET || process.env.AUTH_SECRET,
    ]),
  );
}

export async function newStripeClient() {
  const { default: Stripe } = await import("stripe");
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: stripeVersion,
    maxNetworkRetries: 2,
    timeout: 10000,
  });
}

function requireSetup(condition, message) {
  if (!condition) throw new RequestError(message, 409);
}

export function validPrice(price, term) {
  return (
    price.active &&
    price.livemode === live() &&
    price.currency === "eur" &&
    price.tax_behavior !== "exclusive" &&
    !price.transform_quantity &&
    !price.custom_unit_amount &&
    (!price.billing_scheme || price.billing_scheme === "per_unit") &&
    price.recurring?.usage_type !== "metered" &&
    !price.recurring?.trial_period_days &&
    matchesTerm(price, term)
  );
}

async function verifyPrices(client, previous) {
  const list = await priceList();
  const prices = {};
  for (const plan of plans) {
    let product;
    await Promise.all(
      terms.map(async (term) => {
        const id = configuredPrice(plan, term);
        const price = await client.prices.retrieve(id, { expand: ["product"] });
        const anchor = previous?.prices?.[id];
        const amount = anchor?.amount ?? planAmount(list, plan, term);
        product ??= price.product?.id;
        requireSetup(
          price.id === id &&
            validPrice(price, term) &&
            price.unit_amount === amount &&
            (!price.unit_amount_decimal || Number(price.unit_amount_decimal) === amount) &&
            product &&
            price.product.active &&
            price.product.id === product &&
            (!anchor ||
              (anchor.product === product && anchor.plan === plan && anchor.term === term)),
          `Revisa el precio de Stripe · ${plan} · ${term}.`,
        );
        prices[id] = { product, amount, plan, term };
      }),
    );
  }
  return prices;
}

export function validatePortal(portal) {
  const features = portal.features;
  requireSetup(
    portal.active &&
      portal.livemode === live() &&
      features?.invoice_history?.enabled &&
      features.payment_method_update?.enabled &&
      features.subscription_cancel?.enabled &&
      features.subscription_cancel.mode === "at_period_end" &&
      !features.subscription_update?.enabled,
    "Revisa las facturas, el método de pago y la cancelación al final del periodo en Stripe.",
  );
  return portal.id;
}

async function preparePortal(client, previous) {
  const id = process.env.STRIPE_PORTAL_CONFIGURATION || previous?.portal;
  const configurations = client.billingPortal.configurations;
  if (id) return validatePortal(await configurations.retrieve(id));
  const portal = await configurations.create(
    {
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        subscription_update: { enabled: false },
      },
      metadata: { passly: origin() },
    },
    { idempotencyKey: "passly-portal-" + digest(setupId()) },
  );
  return validatePortal(portal);
}

// The webhook key is returned only once by Stripe. Keep it out of settings,
// editorial backups, logs and responses. Rotation can use a Netlify override.
function sealingKey() {
  requireSetup(process.env.AUTH_SECRET?.length >= 32, "Revisa AUTH_SECRET.");
  return new Uint8Array(
    hkdfSync("sha256", process.env.AUTH_SECRET, setupId(), "Passly Stripe webhook v1", 32),
  );
}

export function stripeSetup() {
  return store().get("stripeSetup", setupId());
}

export async function signingSecret(setup = undefined) {
  if (process.env.STRIPE_WEBHOOK_SECRET) return process.env.STRIPE_WEBHOOK_SECRET;
  const row = setup || (await stripeSetup());
  try {
    const { plaintext } = await compactDecrypt(row.sealed, sealingKey(), {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new RequestError("Configura STRIPE_WEBHOOK_SECRET para este dominio.", 503);
  }
}

async function prepareWebhook(client, previous) {
  const url = origin() + "/api/stripe/webhook";
  if (!url.startsWith("https://")) {
    requireSetup(!live() && process.env.STRIPE_WEBHOOK_SECRET, "Revisa la firma de Stripe CLI.");
    return {};
  }
  let endpoint;
  for await (const item of client.webhookEndpoints.list({ limit: 100 })) {
    if (item.url === url) {
      requireSetup(!endpoint, "Hay dos webhooks de Stripe para esta dirección.");
      endpoint = item;
    }
  }
  if (endpoint) {
    requireSetup(
      endpoint.livemode === live() &&
        endpoint.status === "enabled" &&
        (endpoint.enabled_events.includes("*") ||
          stripeEvents.every((type) => endpoint.enabled_events.includes(type))),
      "Revisa los eventos del webhook de Stripe.",
    );
    requireSetup(
      process.env.STRIPE_WEBHOOK_SECRET || previous?.endpoint === endpoint.id,
      "Configura STRIPE_WEBHOOK_SECRET para el webhook existente.",
    );
    await signingSecret(previous);
    return {
      endpoint: endpoint.id,
      sealed: process.env.STRIPE_WEBHOOK_SECRET ? null : previous.sealed,
    };
  }
  requireSetup(
    !process.env.STRIPE_WEBHOOK_SECRET,
    "No se encuentra el webhook de Stripe para este dominio.",
  );
  const key = sealingKey();
  const created = await client.webhookEndpoints.create(
    {
      url,
      enabled_events: stripeEvents,
      api_version: stripeVersion,
    },
    { idempotencyKey: "passly-webhook-" + digest(setupId()) },
  );
  requireSetup(
    created.secret && created.url === url && created.livemode === live(),
    "Revisa el webhook de Stripe.",
  );
  const sealed = await new CompactEncrypt(new TextEncoder().encode(created.secret))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key);
  return { endpoint: created.id, sealed };
}

export async function prepareStripe(stripe) {
  try {
    const client = stripe || (await newStripeClient());
    const previous = await stripeSetup();
    const prices = await verifyPrices(client, previous);
    const portal = await preparePortal(client, previous);
    const webhook = await prepareWebhook(client, previous);
    await store().save(
      "stripeSetup",
      {
        _id: setupId(),
        prices,
        portal,
        ...webhook,
      },
      previous?.v ?? 0,
    );
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(
      "No se pudo preparar Stripe. Revisa la clave, los precios y los permisos.",
      502,
    );
  }
}
