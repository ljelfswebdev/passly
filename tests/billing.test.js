import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { paidThrough, hasPlus } from "../src/lib/billing/access.js";
import { billingEvent, checkout, reconcile } from "../src/lib/billing/stripe.js";
import { start, owned } from "../src/lib/learning/attempts.js";
const now = Math.floor(Date.now() / 1000);
const price = {
  id: "price_test",
  product: "prod_test",
  currency: "eur",
  unit_amount: 299,
  active: true,
  livemode: false,
  recurring: { interval: "month", interval_count: 1 },
};
const sub = {
  id: "sub",
  customer: "cus",
  livemode: false,
  metadata: { politestId: "student" },
  status: "active",
  items: { data: [{ id: "item", price, quantity: 1 }] },
};
const invoice = {
  id: "in_test",
  customer: "cus",
  status: "paid",
  livemode: false,
  amount_paid: 299,
  currency: "eur",
  parent: { subscription_details: { subscription: "sub" } },
  lines: {
    data: [
      {
        amount: 299,
        parent: { subscription_item_details: { subscription_item: "item", proration: false } },
        pricing: { price_details: { price: "price_test" } },
        period: { end: now + 86400 },
      },
    ],
  },
};
let user, client;
beforeEach(async () => {
  globalThis.__politestTestAdapter = testStore();
  Object.assign(process.env, {
    STRIPE_PRICE_ID: price.id,
    STRIPE_PRODUCT_ID: price.product,
    STRIPE_SECRET_KEY: "sk_test_fixture",
    SMTP_URL: "",
  });
  user = await store().save("users", {
    _id: "student",
    email: "customer@example.test",
    verifiedAt: 1,
    billing: { customer: "cus" },
  });
  client = {
    prices: { retrieve: async () => price },
    customers: { retrieve: async () => ({ id: "cus", metadata: sub.metadata, livemode: false }) },
    checkout: {
      sessions: {
        create: async (payload) => {
          assert.deepEqual(payload.line_items, [{ price: price.id, quantity: 1 }]);
          assert.equal(payload.mode, "subscription");
          return { id: "cs", url: "https://checkout.stripe.test", livemode: false };
        },
        retrieve: async () => ({
          mode: "subscription",
          client_reference_id: "student",
          status: "complete",
          livemode: false,
          currency: "eur",
          customer: "cus",
          subscription: "sub",
        }),
      },
    },
    subscriptions: { list: async () => ({ data: [] }), retrieve: async () => sub },
    invoices: { list: async () => ({ data: [invoice] }) },
  };
});
test("only a paid recurring line with the exact product, price, mode, currency and amount counts", () => {
  assert.equal(paidThrough(invoice, sub), (now + 86400) * 1000);
  for (const patch of [
    { status: "open" },
    { amount_paid: 0 },
    { currency: "usd" },
    { customer: "other" },
    { livemode: true },
    { lines: { data: [] } },
  ])
    assert.equal(paidThrough({ ...invoice, ...patch }, sub), 0);
  assert.equal(paidThrough(invoice, sub, { ...process.env, STRIPE_PRICE_ID: "wrong" }), 0);
  assert.equal(paidThrough(invoice, sub, { ...process.env, STRIPE_PRODUCT_ID: "wrong" }), 0);
});
test("verified accounts only, concurrent checkout, no access on redirect, event replay, cancellation and expiry", async () => {
  await assert.rejects(checkout({ ...user, verifiedAt: null }, client));
  const starts = await Promise.allSettled([checkout(user, client), checkout(user, client)]);
  assert.equal(starts.filter((r) => r.status === "fulfilled").length, 1);
  const get = () => store().get("users", "student");
  assert.equal(hasPlus(await get()), false);
  const event = {
    id: "evt_test",
    livemode: false,
    type: "invoice.paid",
    data: { object: invoice },
  };
  await billingEvent(event, client);
  const active = await get();
  assert.ok(hasPlus(active));
  await billingEvent(event, client);
  assert.equal((await get()).v, active.v);
  client.subscriptions.retrieve = async () => ({ ...sub, cancel_at_period_end: true });
  client.invoices.list = async () => ({ data: [] });
  const ending = await reconcile(active, client);
  assert.ok(ending.billing.ending);
  assert.ok(hasPlus(ending));
  assert.equal(hasPlus(ending, ending.billing.paidThrough), false);
  await assert.rejects(checkout(ending, client));
  const a = await start({ mode: "lesson", stage: "easy", topic: "g04" }, active._id, active);
  const paper = await start(
    { mode: "paper", slug: "cambridge-oral-01", timed: true },
    active._id,
    active,
  );
  await assert.rejects(owned(a.id, active._id, user), { status: 403 });
  assert.equal((await owned(paper.id, active._id, user)).deadline, paper.deadline);
});
test("tampered customer reference and mismatched mode never grant access", async () => {
  client.customers.retrieve = async () => ({
    id: "cus",
    metadata: { politestId: "other" },
    livemode: false,
  });
  await assert.rejects(reconcile(user, client));
  await assert.rejects(billingEvent({ id: "bogus", livemode: true }, client));
});
