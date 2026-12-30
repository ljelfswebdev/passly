import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import { testSandbox } from "../scripts/test-stripe.mjs";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { membership } from "../src/lib/billing/access.js";
import { priceList, savePrice } from "../src/lib/billing/prices.js";
import { plans, terms, planAmount, recurringFor } from "../src/lib/billing/terms.js";
import { billingReady, paymentSettings, savePayments } from "../src/lib/billing/settings.js";
import {
  billingEvent,
  checkout,
  portal,
  reconcile,
  changePlan,
} from "../src/lib/billing/stripe.js";
import {
  stripeVersion,
  stripeEvents,
  signingSecret,
  stripeSetup,
} from "../src/lib/billing/stripe-setup.js";

const admin = { _id: "owner", role: "admin" };
const activate = { mode: "test", confirmed: true, enabled: true, version: 0 };
const origin = "https://passly.example.test";
const returnUrl = origin + "/mi-cuenta/suscripcion";
const webhookKey = "whsec_" + randomBytes(24).toString("hex");
const now = Math.floor(Date.now() / 1000);
const priceId = (plan, term) => "price_" + plan + "_" + term;
const envKey = (plan, term) => "STRIPE_PRICE_" + plan.toUpperCase() + "_" + term.toUpperCase();
const getUser = () => store().get("users", "student");
let prices, user, client, calls, endpoint, configuration, customer, session, sub, invoices, list;

beforeEach(async () => {
  globalThis.__politestTestAdapter = testStore({ empty: true });
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("STRIPE_")) delete process.env[key];
  }
  Object.assign(process.env, {
    STRIPE_SECRET_KEY: "sk_test_fixture",
    NEXT_PUBLIC_SITE_URL: origin,
    AUTH_SECRET: randomBytes(32).toString("hex"),
    RESEND_API_KEY: "fixture",
    RESEND_FROM_EMAIL: "hello@example.test",
    POLITEST_DISABLE_EXTERNAL: "0",
  });
  list = await priceList();
  prices = {};
  for (const plan of plans) {
    for (const term of terms) {
      const id = priceId(plan, term);
      process.env[envKey(plan, term)] = id;
      prices[id] = {
        id,
        active: true,
        currency: "eur",
        livemode: false,
        unit_amount: planAmount(list, plan, term),
        product: "prod_" + plan,
        billing_scheme: "per_unit",
        recurring: { ...recurringFor(term), usage_type: "licensed" },
      };
    }
  }
  user = await store().save("users", {
    _id: "student",
    role: "student",
    active: true,
    email: "member@example.test",
    verifiedAt: 1,
  });
  endpoint = configuration = session = customer = sub = null;
  invoices = [];
  calls = [];
  // Run the installed Stripe SDK, substituting only its HTTP transport.
  client = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: stripeVersion,
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(async (url, init) => {
      const { pathname, searchParams } = new URL(url);
      const headers = new Headers(init.headers);
      assert.equal(headers.get("stripe-version"), stripeVersion);
      const params = init.method === "GET" ? searchParams : new URLSearchParams(init.body);
      const call = {
        path: init.method + " " + pathname,
        params,
        key: headers.get("idempotency-key"),
      };
      calls.push(call);
      return Response.json(reply(call));
    }),
  });
});

function reply({ path, params }) {
  if (path.startsWith("GET /v1/prices/")) {
    const price = prices[path.split("/").pop()];
    return params.get("expand[0]") === "product"
      ? { ...price, product: { id: price.product, active: true } }
      : price;
  }
  switch (path) {
    case "POST /v1/prices":
      return (prices.price_new = {
        ...prices.price_plus_monthly,
        id: "price_new",
        unit_amount: Number(params.get("unit_amount")),
        product: params.get("product"),
      });
    case "POST /v1/billing_portal/configurations":
      configuration = {
        id: "bpc_passly",
        active: true,
        livemode: false,
        features: {
          invoice_history: { enabled: params.get("features[invoice_history][enabled]") === "true" },
          payment_method_update: {
            enabled: params.get("features[payment_method_update][enabled]") === "true",
          },
          subscription_cancel: {
            enabled: params.get("features[subscription_cancel][enabled]") === "true",
            mode: params.get("features[subscription_cancel][mode]"),
          },
          subscription_update: {
            enabled: params.get("features[subscription_update][enabled]") === "true",
          },
        },
      };
      return configuration;
    case "GET /v1/billing_portal/configurations/bpc_passly":
      return configuration;
    case "GET /v1/webhook_endpoints":
      return { object: "list", has_more: false, data: endpoint ? [endpoint] : [] };
    case "POST /v1/webhook_endpoints":
      endpoint = {
        id: "we_passly",
        url: params.get("url"),
        enabled_events: [...params]
          .filter(([k]) => k.startsWith("enabled_events["))
          .map(([, v]) => v),
        status: "enabled",
        livemode: false,
      };
      return { ...endpoint, secret: webhookKey };
    case "POST /v1/customers":
      customer = {
        id: "cus_1",
        metadata: { politestId: params.get("metadata[politestId]") },
        livemode: false,
      };
      return customer;
    case "GET /v1/customers/cus_1":
      return customer;
    case "GET /v1/subscriptions":
      return { data: sub ? [sub] : [], has_more: false };
    case "POST /v1/checkout/sessions":
      session = {
        id: "cs_1",
        mode: params.get("mode"),
        amount_total: prices[params.get("line_items[0][price]")].unit_amount,
        client_reference_id: params.get("client_reference_id"),
        customer: params.get("customer"),
        currency: "eur",
        status: "open",
        url: "https://checkout.stripe.test/pay",
        livemode: false,
      };
      return session;
    case "POST /v1/checkout/sessions/cs_1/expire":
      session.status = "expired";
      return session;
    case "GET /v1/checkout/sessions/cs_1":
      return session;
    case "GET /v1/subscriptions/sub_1":
      return sub;
    case "POST /v1/subscriptions/sub_1":
      sub.items.data[0].price = prices[params.get("items[0][price]")];
      return sub;
    case "GET /v1/invoices":
      return { data: invoices, has_more: false };
    case "POST /v1/billing_portal/sessions":
      return { url: "https://billing.stripe.test/manage" };
    case "GET /v1/charges/ch_1":
      return { customer: customer.id };
    default:
      assert.fail(path);
  }
}

function quote(plan = "plus", term = "monthly") {
  return { plan, term, amount: planAmount(list, plan, term), version: list.v, eligible: "yes" };
}

async function start(input = quote()) {
  await savePayments(admin, activate, client);
  await checkout(user, client, input);
}

function complete() {
  session.status = "complete";
  session.subscription = "sub_1";
  const params = calls.findLast((call) => call.path === "POST /v1/checkout/sessions").params;
  sub = {
    id: session.subscription,
    customer: customer.id,
    metadata: { politestId: params.get("subscription_data[metadata][politestId]") },
    status: "active",
    livemode: false,
    items: {
      data: [
        {
          id: "si_1",
          quantity: 1,
          price: prices[params.get("line_items[0][price]")],
          current_period_end: now + 86400,
        },
      ],
    },
  };
}

function pay() {
  const item = sub.items.data[0];
  invoices.unshift({
    id: "in_" + invoices.length,
    currency: "eur",
    status: "paid",
    livemode: false,
    customer: customer.id,
    parent: { subscription_details: { subscription: sub.id } },
    amount_paid: item.price.unit_amount,
    lines: {
      data: [
        {
          amount: item.price.unit_amount,
          parent: { subscription_item_details: { subscription_item: item.id, proration: false } },
          pricing: { price_details: { price: item.price.id } },
          period: { end: item.current_period_end },
        },
      ],
    },
  });
}

async function send(type, id, object = { customer: customer.id }) {
  const payload = JSON.stringify({ id, type, data: { object }, livemode: false });
  const header = client.webhooks.generateTestHeaderString({ payload, secret: webhookKey });
  const event = client.webhooks.constructEvent(payload, header, await signingSecret());
  await billingEvent(event, client);
  return getUser();
}

test("admin activation validates all nine rates, provisions once and protects the signing secret", async () => {
  assert.equal(billingReady(), true);
  await assert.rejects(savePayments(user, activate, client), { status: 403 });
  await assert.rejects(savePayments(admin, { ...activate, confirmed: false }, client));
  assert.equal(calls.length, 0);
  await savePayments(admin, activate, client);
  assert.equal(calls.filter(({ path }) => path.startsWith("GET /v1/prices/")).length, 9);
  assert.deepEqual(endpoint.enabled_events, stripeEvents);
  assert.equal(endpoint.url, origin + "/api/stripe/webhook");
  assert.equal(calls.at(-1).params.get("api_version"), stripeVersion);
  assert.equal(await signingSecret(), webhookKey);
  assert.ok(!JSON.stringify([await stripeSetup(), await paymentSettings()]).includes(webhookKey));
  await savePayments(admin, { ...activate, version: 1, enabled: false }, client);
  await savePayments(admin, { ...activate, version: 2 }, client);
  assert.equal(calls.filter(({ path }) => path.startsWith("POST")).length, 2);
  assert.equal((await paymentSettings()).enabled, true);
  process.env.AUTH_SECRET = randomBytes(32).toString("hex");
  assert.equal((await paymentSettings()).enabled, false);
  await assert.rejects(signingSecret());
  process.env.STRIPE_WEBHOOK_SECRET = webhookKey;
  await savePayments(admin, { ...activate, version: 3 }, client);
  assert.equal((await paymentSettings()).enabled, true);
  endpoint.status = "disabled";
  await assert.rejects(savePayments(admin, { ...activate, version: 4 }, client));
});

test("incomplete or mismatched Stripe configuration cannot open sales", async () => {
  const key = envKey("teacher", "annual");
  for (const value of ["", "prod_test", "price_plus_monthly"]) {
    process.env[key] = value;
    assert.equal(billingReady(), false);
  }
  process.env[key] = "price_teacher_annual";
  const price = prices.price_teacher_annual;
  for (const patch of [
    { currency: "usd" },
    { active: false },
    { livemode: true },
    { unit_amount: 50 },
    { tax_behavior: "exclusive" },
    { product: "prod_other" },
    { recurring: recurringFor("monthly") },
    { recurring: { ...price.recurring, usage_type: "metered" } },
  ]) {
    prices.price_teacher_annual = { ...price, ...patch };
    await assert.rejects(savePayments(admin, activate, client), { status: 409 });
    assert.equal((await paymentSettings()).enabled, false);
  }
  assert.ok(!calls.some(({ path }) => path.startsWith("POST")));
});

for (const plan of plans) {
  for (const term of terms) {
    test(`Stripe SDK · ${plan} ${term} checkout and signed invoice`, async () => {
      await start(quote(plan, term));
      const { params, key } = calls.at(-1);
      assert.ok(key);
      assert.equal(params.get("line_items[0][price]"), priceId(plan, term));
      assert.equal(params.get("line_items[0][quantity]"), "1");
      assert.equal(params.get("adaptive_pricing[enabled]"), "false");
      assert.equal(params.get("payment_method_types[0]"), "card");
      assert.equal(params.get("success_url"), returnUrl + "?pago=pendiente");
      assert.equal(params.get("cancel_url"), returnUrl + "?pago=volver");
      assert.equal(membership(await getUser()), "free");
      complete();
      assert.equal(membership(await send("checkout.session.completed", "evt_1")), "free");
      pay();
      const active = await send("invoice.paid", "evt_2");
      assert.equal(membership(active), plan);
      assert.equal(active.billing.product, "prod_" + plan);
      assert.equal(active.billing.pending, null);
      assert.equal((await send("invoice.paid", "evt_2")).v, active.v);
      assert.deepEqual(await store().list("receipts"), []);
      process.env[envKey(plan, term)] += "new";
      assert.equal((await paymentSettings()).enabled, false);
      assert.equal(membership(await reconcile(active, client)), plan);
    });
  }
}

test("expired checkout can be replaced and a failed webhook retries safely", async () => {
  await start();
  const first = calls.at(-1).key;
  session.status = "expired";
  const expired = await send("checkout.session.expired", "evt_expired");
  assert.equal(expired.billing.pending, null);
  await checkout(expired, client, quote());
  assert.notEqual(first, calls.at(-1).key);
  complete();
  pay();
  customer.metadata.politestId = "different";
  await assert.rejects(send("invoice.paid", "evt_retry"));
  assert.equal((await store().get("events", "evt_retry")).status, "failed");
  assert.equal(membership(await getUser()), "free");
  customer.metadata.politestId = user._id;
  assert.equal(membership(await send("invoice.paid", "evt_retry")), "plus");
  assert.equal((await store().get("events", "evt_retry")).status, "done");
});

test("sales closed keeps the portal, cancellation and reactivation available", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: "mail" }));
  await start();
  complete();
  pay();
  const active = await send("invoice.paid", "evt_start");
  await savePayments(admin, { ...activate, enabled: false, version: 1 }, client);
  assert.equal((await portal(active, false, client)).url, "https://billing.stripe.test/manage");
  assert.equal(calls.at(-1).params.get("configuration"), "bpc_passly");
  assert.equal(calls.at(-1).params.get("return_url"), returnUrl);
  await portal(active, true, client);
  assert.equal(calls.at(-1).params.get("flow_data[subscription_cancel][subscription]"), sub.id);
  sub.cancel_at_period_end = true;
  const ending = await send("customer.subscription.updated", "evt_cancel");
  assert.equal(ending.billing.ending, true);
  assert.equal(membership(ending), "plus");
  assert.equal(membership(ending, ending.billing.paidThrough), "free");
  sub.cancel_at_period_end = false;
  const resumed = await send("customer.subscription.updated", "evt_resume");
  assert.equal(resumed.billing.ending, false);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  configuration.features.subscription_update.enabled = true;
  await assert.rejects(portal(resumed, false, client), { status: 409 });
});

test("payment failures notify once, recover on renewal and ignore late failures", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: "mail" }));
  await start();
  complete();
  pay();
  const active = await send("invoice.paid", "evt_paid");
  const failure = { ...invoices[0], status: "open", id: "in_next" };
  sub.status = "past_due";
  const overdue = await send("invoice.payment_failed", "evt_fail", failure);
  assert.equal(overdue.billing.paidThrough, active.billing.paidThrough);
  assert.equal(membership(overdue, active.billing.paidThrough), "free");
  await send("invoice.payment_failed", "evt_again", failure);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  sub.status = "active";
  sub.items.data[0].current_period_end += 30 * 86400;
  pay();
  const renewed = await send("invoice.paid", "evt_renewal");
  assert.ok(renewed.billing.paidThrough > active.billing.paidThrough);
  await send("invoice.payment_failed", "evt_late", { ...failure, id: "in_older" });
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  await send("charge.refunded", "evt_refund");
  await send("charge.dispute.created", "evt_dispute", { charge: "ch_1" });
  for (const id of ["evt_refund", "evt_dispute"]) {
    assert.equal((await store().get("events", id)).requiresReview, true);
  }
});

test("cross-product switch waits for settlement, rejects offline invoices and retains the original coverage", async () => {
  await start(quote("juniors", "quarterly"));
  complete();
  pay();
  const active = await send("invoice.paid", "evt_paid");
  await changePlan(active, { ...quote("teacher", "quarterly"), confirm: "yes" }, client);
  assert.equal(calls.at(-1).params.get("proration_behavior"), "none");
  const scheduled = await send("customer.subscription.updated", "evt_change");
  assert.equal(membership(scheduled), "juniors");
  sub.items.data[0].current_period_end += 90 * 86400;
  pay();
  invoices[0].amount_paid_off_stripe = invoices[0].amount_paid;
  assert.equal(membership(await send("invoice.paid", "evt_offline")), "juniors");
  invoices[0].amount_paid_off_stripe = 0;
  const changed = await send("invoice.paid", "evt_paid_next");
  assert.equal(membership(changed), "teacher");
  assert.equal(changed.billing.product, "prod_teacher");
});

test("admin repricing creates a rate on the verified product for new members", async () => {
  await savePayments(admin, activate, client);
  await savePrice(admin, { version: 0, kind: "base", amount: 649 });
  list = await priceList();
  await checkout(user, client, quote());
  assert.equal(calls.at(-1).params.get("line_items[0][price]"), "price_new");
  assert.equal(prices.price_new.unit_amount, 649);
  assert.equal(prices.price_new.product, "prod_plus");
  complete();
  pay();
  const paid = await send("invoice.paid", "evt_paid");
  assert.equal(membership(paid), "plus");
});

test("simultaneous subscription, payment and duplicate events converge without extra mail", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: "mail" }));
  await start();
  complete();
  pay();
  await Promise.all([
    send("invoice.paid", "evt_payment"),
    send("invoice.paid", "evt_payment"),
    send("checkout.session.completed", "evt_complete"),
    send("customer.subscription.created", "evt_subscription"),
  ]);
  assert.equal(membership(await getUser()), "plus");
  assert.equal((await store().list("events", { status: "done" })).length, 3);
  sub.status = "past_due";
  await Promise.all(
    [1, 2, 3].map(() => send("invoice.payment_failed", "evt_concurrent", invoices[0])),
  );
  assert.equal(globalThis.fetch.mock.callCount(), 1);
});

test("lost checkout response releases the lock and retries with the same idempotency key", async (t) => {
  const create = client.checkout.sessions.create.bind(client.checkout.sessions);
  t.mock.method(
    client.checkout.sessions,
    "create",
    async (...args) => {
      await create(...args);
      throw new Error("response lost");
    },
    { times: 1 },
  );
  await assert.rejects(start(), /response lost/);
  const previous = calls.at(-1).key;
  const retry = await getUser();
  assert.equal(retry.billing.lock, 0);
  assert.equal(membership(retry), "free");
  await checkout(retry, client, quote());
  assert.equal(calls.at(-1).key, previous);
  assert.equal((await getUser()).billing.pending, session.id);
  assert.equal(calls.filter(({ path }) => path === "POST /v1/customers").length, 1);
});

test("Netlify previews cannot open live checkout with the nine production rates", () => {
  Object.assign(process.env, {
    NODE_ENV: "production",
    STRIPE_SECRET_KEY: "sk_live_fixture",
    NETLIFY: "true",
    CONTEXT: "deploy-preview",
    POLITEST_LIVE: "yes",
  });
  assert.equal(billingReady(), false);
  process.env.CONTEXT = "production";
  assert.equal(billingReady(), true);
  process.env.POLITEST_LIVE = "no";
  assert.equal(billingReady(), false);
});

test("sandbox command refuses live keys, creates no customers and expires each checkout", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_live_fixture";
  await assert.rejects(testSandbox(client));
  assert.equal(calls.length, 0);
  process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
  assert.equal((await testSandbox(client)).length, 9);
  assert.equal(calls.filter(({ path }) => path.endsWith("/expire")).length, 9);
  assert.ok(!calls.some(({ path }) => path.includes("customers")));
  for (const { params } of calls.filter(({ path }) => path === "POST /v1/checkout/sessions")) {
    assert.equal(params.has("customer"), false);
  }
});
