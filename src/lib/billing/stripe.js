import { randomUUID } from "node:crypto";
import { store, update } from "../db.js";
import { RequestError } from "../request-error.js";
import { mail, mailReady } from "../mail.js";
import { siteUrl, requireUser } from "../auth.js";
import { fmt } from "../learning/constants.js";
import { fee, paidThrough, hasPaidPlus, tierOverride, hasSubscription } from "./access.js";
const config = process.env;
const url = () => siteUrl() + "/mi-cuenta/suscripcion";
const live = () => config.STRIPE_SECRET_KEY?.startsWith("sk_live_");
export function billingReady() {
  if (process.env.POLITEST_DEMO === "1") return false;
  return !!(
    config.STRIPE_PRICE_ID &&
    config.STRIPE_PRODUCT_ID &&
    config.STRIPE_WEBHOOK_SECRET &&
    config.STRIPE_PORTAL_CONFIGURATION &&
    mailReady() &&
    (config.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
      (live() &&
        config.POLITEST_LIVE === "yes" &&
        config.NODE_ENV === "production" &&
        siteUrl().startsWith("https://")))
  );
}
function ensure(ok, message = "No se ha podido verificar la suscripción.") {
  if (!ok) throw new RequestError(message, 409);
}
export async function stripeClient() {
  ensure(billingReady(), "Los pagos aún no están disponibles.");
  const { default: Stripe } = await import(/* webpackIgnore: true */ "stripe");
  return new Stripe(config.STRIPE_SECRET_KEY, {
    apiVersion: "2025-11-17.clover",
    maxNetworkRetries: 2,
    timeout: 10000,
  });
}
function customerOk(u, c) {
  ensure(
    !c.deleted &&
      c.metadata?.politestId === u._id &&
      u.billing?.customer === c.id &&
      c.livemode === live(),
  );
}
export async function checkout(user, stripe) {
  requireUser(user);
  ensure(user.verifiedAt, "Verifica tu correo antes de contratar Plus.");
  ensure(
    tierOverride(user) === "auto",
    "El equipo gestiona tu acceso. No necesitas iniciar un pago.",
  );
  ensure(!hasPaidPlus(user), "Ya tienes Plus.");
  const client = stripe || (await stripeClient());
  const p = await client.prices.retrieve(config.STRIPE_PRICE_ID);
  ensure(
    p.active &&
      p.id === config.STRIPE_PRICE_ID &&
      p.product === config.STRIPE_PRODUCT_ID &&
      p.currency === "eur" &&
      p.unit_amount === fee &&
      p.recurring?.interval === "month" &&
      p.recurring.interval_count === 1 &&
      p.livemode === live() &&
      p.tax_behavior !== "exclusive",
  );
  let u = await update("users", user._id, (v) => {
    const b = v.billing || {};
    ensure(
      tierOverride(v) === "auto" &&
        !hasPaidPlus(v) &&
        !b.pending &&
        !(b.lock > Date.now()) &&
        !hasSubscription(v),
      "Ya hay una suscripción o un pago en curso.",
    );
    return {
      ...v,
      billing: { ...b, lock: Date.now() + 90000, checkoutKey: b.checkoutKey || randomUUID() },
    };
  });
  let id = u.billing.customer;
  const metadata = { politestId: u._id };
  if (!id) {
    const c = await client.customers.create(
      { email: u.email, metadata },
      { idempotencyKey: "politest-user-" + u._id },
    );
    id = c.id;
    u = await update("users", u._id, (v) => ({ ...v, billing: { ...v.billing, customer: id } }));
  }
  customerOk(u, await client.customers.retrieve(id));
  const subs = await client.subscriptions.list({ customer: id, status: "all", limit: 100 });
  ensure(
    !subs.has_more &&
      !subs.data.some((s) => !["canceled", "incomplete_expired"].includes(s.status)),
    "Ya tienes una suscripción pendiente o activa.",
  );
  const session = await client.checkout.sessions.create(
    {
      customer: id,
      mode: "subscription",
      client_reference_id: u._id,
      line_items: [{ price: p.id, quantity: 1 }],
      subscription_data: { metadata },
      metadata,
      success_url: url() + "?pago=pendiente",
      cancel_url: url() + "?pago=volver",
    },
    { idempotencyKey: "politest-" + u.billing.checkoutKey },
  );
  ensure(session.url && session.livemode === live());
  await update("users", u._id, (v) => ({
    ...v,
    billing: { ...v.billing, lock: 0, pending: session.id },
  }));
  return { url: session.url };
}
export async function portal(user, cancel) {
  requireUser(user);
  const b = user.billing;
  ensure(b?.customer && b.subscription);
  const client = await stripeClient();
  customerOk(user, await client.customers.retrieve(b.customer));
  const configuration = config.STRIPE_PORTAL_CONFIGURATION;
  const options = await client.billingPortal.configurations.retrieve(configuration);
  ensure(
    options.features.subscription_cancel.enabled &&
      options.features.subscription_cancel.mode === "at_period_end" &&
      !options.features.subscription_update?.enabled,
    "El portal debe permitir cancelar al final del periodo pagado.",
  );
  const session = await client.billingPortal.sessions.create({
    customer: b.customer,
    configuration,
    return_url: url(),
    ...(cancel
      ? {
          flow_data: {
            type: "subscription_cancel",
            subscription_cancel: { subscription: b.subscription },
          },
        }
      : {}),
  });
  return { url: session.url };
}
export async function reconcile(user, client) {
  const b = user.billing;
  if (!b?.customer) return user;
  customerOk(user, await client.customers.retrieve(b.customer));
  let id = b.subscription,
    pending = b.pending;
  if (pending) {
    const session = await client.checkout.sessions.retrieve(pending);
    ensure(
      session.customer === b.customer &&
        session.client_reference_id === user._id &&
        session.mode === "subscription" &&
        session.livemode === live(),
    );
    if (session.status === "expired") pending = null;
    if (session.status === "complete") {
      ensure(session.subscription && session.currency === "eur");
      id = session.subscription;
    }
  }
  if (!id) {
    if (pending === b.pending) return user;
    return store().save(
      "users",
      { ...user, billing: { ...b, pending, checkoutKey: null } },
      user.v,
    );
  }
  const s = await client.subscriptions.retrieve(id);
  ensure(s.customer === b.customer && s.metadata?.politestId === user._id && s.livemode === live());
  const invoices = await client.invoices.list({
    subscription: id,
    customer: b.customer,
    status: "paid",
    limit: 5,
  });
  const through = Math.max(0, ...invoices.data.map((i) => paidThrough(i, s)));
  const verified = through > 0;
  if (verified && pending && s.id !== b.subscription) pending = null;
  const billing = {
    ...b,
    pending,
    checkoutKey: pending ? b.checkoutKey : null,
    subscription: s.id,
    status: s.status,
    price: config.STRIPE_PRICE_ID,
    product: config.STRIPE_PRODUCT_ID,
    live: s.livemode,
    verified:
      verified ||
      (b.subscription === s.id &&
        b.verified &&
        b.product === config.STRIPE_PRODUCT_ID &&
        b.price === config.STRIPE_PRICE_ID),
    paidThrough: Math.max(b.subscription === s.id ? b.paidThrough || 0 : 0, through),
    ending: s.cancel_at_period_end || s.status === "canceled",
    checked: Date.now(),
  };
  if (s.status === "incomplete_expired") {
    billing.pending = null;
    billing.checkoutKey = null;
  }
  const updated = await store().save("users", { ...user, billing }, user.v);
  if (!b.ending && billing.ending && billing.paidThrough)
    await mail(
      user.email,
      "Cancelación confirmada",
      "Has cancelado la renovación. Acceso hasta el " + fmt(billing.paidThrough, user.zone) + ".",
    ).catch(() => false);
  return updated;
}
export async function billingEvent(event, client) {
  ensure(event.livemode === live());
  const db = store();
  let row = await db.get("events", event.id);
  if (row?.status === "done") return;
  if (!row)
    row = await db.save("events", {
      _id: event.id,
      created: Date.now(),
      type: event.type,
      status: "received",
    });
  const obj = event.data.object;
  const tracked =
    /^(checkout\.session\.(completed|expired|async_payment_succeeded)|invoice\.(paid|payment_failed)|customer\.subscription\.(created|updated|deleted)|charge\.(refunded|dispute\..+))$/;
  try {
    if (tracked.test(event.type)) {
      const customer =
        obj.customer ||
        (/dispute/.test(event.type) && obj.charge
          ? (await client.charges.retrieve(obj.charge)).customer
          : null);
      const [u] = customer ? await db.list("users", { "billing.customer": customer }) : [];
      if (u) {
        await reconcile(u, client);
        if (event.type === "invoice.payment_failed" && !(await db.get("notifications", obj.id))) {
          await mail(
            u.email,
            "No se pudo renovar Plus",
            "Revisa el método de pago en " +
              url() +
              ". El acceso se mantiene hasta el fin del periodo pagado.",
          );
          await db.save("notifications", { _id: obj.id, created: Date.now() });
        }
      }
      if (event.type.startsWith("charge.")) row.requiresReview = true;
    }
    await db.save("events", { ...row, status: "done" }, row.v);
  } catch (e) {
    await db.save("events", { ...row, status: "failed" }, row.v);
    throw e;
  }
}
