import { recordReceipts } from "./report.js";
import { matchesTerm, recurringFor } from "./terms.js";
import { confirmPrice } from "./prices.js";
import { randomUUID } from "node:crypto";
import { store, update } from "../db.js";
import { RequestError } from "../request-error.js";
import { mail } from "../mail.js";
import { billingReady, paymentSettings, stripeAvailable } from "./settings.js";
import { siteUrl, requireUser } from "../auth.js";
import { fmt } from "../learning/constants.js";
import { membership, paidThrough, hasPaidPlus, tierOverride, hasSubscription } from "./access.js";
import {
  configuredPrice,
  live,
  newStripeClient,
  stripeEvents,
  stripeSetup,
  usesPriceIds,
  validPrice,
  validatePortal,
} from "./stripe-setup.js";
export { billingReady };

const config = process.env;
const url = () => siteUrl() + "/mi-cuenta/suscripcion";

function ensure(ok, message = "No se ha podido verificar la suscripción.") {
  if (!ok) throw new RequestError(message, 409);
}
export async function stripeClient() {
  ensure(stripeAvailable(), "Los pagos aún no están disponibles.");
  return newStripeClient();
}
function customerOk(u, c) {
  ensure(
    !c.deleted &&
      c.metadata?.politestId === u._id &&
      u.billing?.customer === c.id &&
      c.livemode === live(),
  );
}
// Preserve existing monthly keys. Identical amounts on other schedules need distinct prices.
async function recurringPrice(client, { amount, term, plan }) {
  const mapped = usesPriceIds();
  const reference = mapped ? configuredPrice(plan, term) : config.STRIPE_PRICE_ID;
  const anchor = mapped ? (await stripeSetup())?.prices?.[reference] : null;
  ensure(!mapped || anchor);
  const product = anchor?.product ?? config.STRIPE_PRODUCT_ID;
  if (anchor?.amount === amount) {
    const price = await client.prices.retrieve(reference);
    ensure(
      price.id === reference &&
        price.product === product &&
        price.unit_amount === amount &&
        validPrice(price, term),
    );
    return price;
  }
  // Admin edits and discounts use a reusable rate on the same verified product.
  const base = [live() ? "live" : "test", product, amount].join("-");
  const key = term === "monthly" ? base : base + "-" + term;
  const saved = await store().get("stripePrices", key);
  const id = saved?.price || reference;
  let price = await client.prices.retrieve(id);
  ensure(price.id === id && price.product === product && price.livemode === live());
  if (!saved && (price.unit_amount !== amount || !matchesTerm(price, term))) {
    price = await client.prices.create(
      {
        product,
        unit_amount: amount,
        currency: "eur",
        recurring: recurringFor(term),
        tax_behavior: "inclusive",
      },
      { idempotencyKey: "passly-price-" + key },
    );
  }
  ensure(
    price.id &&
      price.product === product &&
      price.unit_amount === amount &&
      validPrice(price, term),
  );
  if (!saved && price.id !== id)
    await store().insertMissing("stripePrices", [{ _id: key, price: price.id }]);
  return price;
}

async function selection(user, input) {
  const teacher = input.plan === "teacher";
  if (teacher && user.accountType !== "teacher")
    ensure(input.eligible === "yes", "Confirma los requisitos para el plan Teacher.");
  const quote = await confirmPrice(input, teacher);
  if (teacher && user.accountType !== "teacher")
    return { ...quote, eligibilityConfirmedAt: Date.now() };
  return quote;
}

// Replace the existing subscription item without a second checkout. Access follows
// the paid period. A new invoice must verify the new price before it activates.
export async function changePlan(user, input, stripe = undefined) {
  requireUser(user);
  const settings = await paymentSettings();
  const b = user.billing;
  ensure(
    settings.ready &&
      settings.enabled &&
      user.verifiedAt &&
      tierOverride(user) === "auto" &&
      hasPaidPlus(user) &&
      hasSubscription(user) &&
      !b.pending &&
      !b.ending &&
      !b.nextPlan &&
      b.status === "active" &&
      input.confirm === "yes",
  );
  const quote = await selection(user, input);
  // Changing intervals in place would reset the billing date and charge immediately.
  ensure(quote.plan !== membership(user) && quote.term === (b.agreement?.term ?? "monthly"));
  const client = stripe || (await stripeClient());
  customerOk(user, await client.customers.retrieve(b.customer));
  const sub = await client.subscriptions.retrieve(b.subscription);
  const item = sub.items.data[0];
  ensure(
    sub.customer === b.customer &&
      sub.metadata?.politestId === user._id &&
      sub.livemode === live() &&
      sub.status === "active" &&
      !sub.cancel_at_period_end &&
      sub.items.data.length === 1 &&
      item.quantity === 1 &&
      item.price.id === b.price &&
      matchesTerm(item.price, quote.term) &&
      item.current_period_end * 1000 === b.paidThrough &&
      b.paidThrough > Date.now(),
  );
  const price = await recurringPrice(client, quote);
  await selection(user, input);
  const current = await paymentSettings();
  ensure(
    current.enabled && current.ready && current.version === settings.version,
    "Los pagos aún no están disponibles.",
  );
  const nextPlan = { ...quote, price: price.id, product: price.product };
  const saved = await store().save("users", { ...user, billing: { ...b, nextPlan } }, user.v);
  try {
    await client.subscriptions.update(
      sub.id,
      {
        items: [{ id: item.id, price: price.id, quantity: 1 }],
        proration_behavior: "none",
      },
      { idempotencyKey: "passly-change-" + sub.id + "-" + saved.v },
    );
  } catch (error) {
    // A transport error may arrive after Stripe has applied the change.
    const actual = await client.subscriptions.retrieve(sub.id);
    if (actual.items.data[0].price.id !== price.id) {
      await store().save("users", user, saved.v);
      throw error;
    }
  }
  return { next: "/mi-cuenta/suscripcion" };
}

export async function checkout(user, stripe, input = {}) {
  requireUser(user);
  const settings = await paymentSettings();
  ensure(settings.enabled && settings.ready, "Los pagos aún no están disponibles.");
  ensure(user.verifiedAt, "Verifica tu correo antes de suscribirte.");
  ensure(
    tierOverride(user) === "auto",
    "El equipo gestiona tu acceso. No necesitas iniciar un pago.",
  );
  ensure(!hasPaidPlus(user), "Ya tienes una suscripción.");
  const quote = await selection(user, input);
  const client = stripe || (await stripeClient());
  const p = await recurringPrice(client, quote);
  const agreement = { ...quote, price: p.id, product: p.product };
  const u = await update("users", user._id, (v) => {
    const b = v.billing || {};
    ensure(
      v.verifiedAt &&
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
  try {
    return await startSession(u, client, agreement, input.eligible, settings.version);
  } catch (error) {
    // Keep the same Stripe idempotency key if the network failed after creation.
    await update("users", u._id, (v) => {
      if (v.billing?.lock !== u.billing.lock || v.billing.pending) return null;
      return { ...v, billing: { ...v.billing, lock: 0 } };
    });
    throw error;
  }
}

export function checkoutParameters(customer, owner, price) {
  const metadata = { politestId: owner };
  return {
    customer,
    mode: "subscription",
    client_reference_id: owner,
    currency: "eur",
    adaptive_pricing: { enabled: false },
    payment_method_types: ["card"],
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata },
    metadata,
    success_url: url() + "?pago=pendiente",
    cancel_url: url() + "?pago=volver",
  };
}

async function startSession(u, client, agreement, eligible, version) {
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
  await selection(u, { ...agreement, eligible });
  const current = await paymentSettings();
  ensure(
    current.enabled && current.ready && current.version === version,
    "Los pagos aún no están disponibles.",
  );
  const session = await client.checkout.sessions.create(
    checkoutParameters(id, u._id, agreement.price),
    { idempotencyKey: "politest-" + u.billing.checkoutKey + "-" + agreement.price },
  );
  ensure(session.id && session.url && session.livemode === live());
  await update("users", u._id, (v) => {
    ensure(v.billing?.lock === u.billing.lock && !v.billing.pending);
    return {
      ...v,
      billing: { ...v.billing, lock: 0, pending: session.id, pendingPlan: agreement },
    };
  });
  return { url: session.url };
}
export async function portal(user, cancel, stripe = undefined) {
  requireUser(user);
  const b = user.billing;
  ensure(b?.customer && b.subscription);
  const client = stripe || (await stripeClient());
  customerOk(user, await client.customers.retrieve(b.customer));
  const configuration = config.STRIPE_PORTAL_CONFIGURATION || (await stripeSetup())?.portal;
  ensure(configuration);
  validatePortal(await client.billingPortal.configurations.retrieve(configuration));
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
export async function reconcile(user, client, retries = 3) {
  const b = user.billing;
  if (!b?.customer) return user;
  customerOk(user, await client.customers.retrieve(b.customer));
  let completed = false;
  let id = b.subscription,
    pending = b.pending,
    agreement = b.agreement;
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
      completed = true;
      agreement = b.pendingPlan;
    }
  }
  if (!id) {
    if (pending === b.pending) return user;
    return store().save(
      "users",
      { ...user, billing: { ...b, pending, pendingPlan: null, checkoutKey: null } },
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
  let nextPlan = completed ? null : b.nextPlan;
  if (nextPlan && invoices.data.some((i) => paidThrough(i, s, config, nextPlan) > b.paidThrough)) {
    agreement = nextPlan;
    nextPlan = null;
  }
  const through = Math.max(0, ...invoices.data.map((i) => paidThrough(i, s, config, agreement)));
  const verified = through > 0;
  if (verified) await recordReceipts(user, s, invoices.data, agreement, config);
  if (verified && completed) pending = null;
  const billing = {
    ...b,
    pending,
    checkoutKey: pending ? b.checkoutKey : null,
    subscription: s.id,
    status: s.status,
    agreement,
    nextPlan,
    pendingPlan: pending ? b.pendingPlan : null,
    price: agreement?.price ?? config.STRIPE_PRICE_ID,
    product: agreement?.product ?? config.STRIPE_PRODUCT_ID,
    live: s.livemode,
    verified:
      verified ||
      (b.subscription === s.id &&
        b.verified &&
        b.product === (agreement?.product ?? config.STRIPE_PRODUCT_ID) &&
        b.price === (agreement?.price ?? config.STRIPE_PRICE_ID)),
    paidThrough: Math.max(b.subscription === s.id ? b.paidThrough || 0 : 0, through),
    ending: s.cancel_at_period_end || s.status === "canceled",
    checked: Date.now(),
  };
  // A verified invoice records one redemption per subscription, including after cancellation.
  if (verified && agreement?.code && !b.redemptions?.some((entry) => entry.subscription === s.id)) {
    billing.redemptions = [
      {
        code: agreement.code,
        amount: agreement.amount,
        subscription: s.id,
        created: s.created ? s.created * 1000 : Date.now(),
      },
      ...(b.redemptions || []),
    ];
  }
  if (completed && ["incomplete_expired", "canceled"].includes(s.status)) {
    billing.pendingPlan = null;
    billing.pending = null;
    billing.checkoutKey = null;
  }
  let updated;
  try {
    updated = await store().save("users", { ...user, billing }, user.v);
  } catch (error) {
    // Checkout, invoice and subscription events often arrive together.
    if (error.status !== 409 || !retries) throw error;
    const latest = await store().get("users", user._id);
    if (latest?.billing?.customer !== b.customer) throw error;
    return reconcile(latest, client, retries - 1);
  }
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
  const previous = await db.get("events", event.id);
  if (previous?.status === "done") return;
  if (previous?.status === "received" && previous.started > Date.now() - 60000) return;
  let row;
  try {
    row = await db.save(
      "events",
      {
        _id: event.id,
        created: previous?.created ?? Date.now(),
        started: Date.now(),
        type: event.type,
        status: "received",
      },
      previous?.v ?? 0,
    );
  } catch (error) {
    if (error.status === 409 && (await db.get("events", event.id))?.status !== "failed") return;
    throw error;
  }
  const obj = event.data.object;
  try {
    if (stripeEvents.includes(event.type)) {
      const customer =
        obj.customer ||
        (/dispute/.test(event.type) && obj.charge
          ? (await client.charges.retrieve(obj.charge)).customer
          : null);
      const [u] = customer ? await db.list("users", { "billing.customer": customer }) : [];
      if (u) {
        const updated = await reconcile(u, client);
        const billing = updated.billing;
        // An older failure may be delivered after a successful retry or a replacement subscription.
        if (
          event.type === "invoice.payment_failed" &&
          billing.status === "past_due" &&
          obj.parent?.subscription_details?.subscription === billing.subscription &&
          !(await db.get("notifications", obj.id))
        ) {
          const delivered = await mail(
            u.email,
            "No se pudo renovar la suscripción",
            "Revisa el método de pago en " +
              url() +
              ". El acceso se mantiene hasta el fin del periodo pagado.",
          );
          ensure(delivered);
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
