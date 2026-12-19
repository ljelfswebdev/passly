import { readPublished } from "../src/lib/admin/catalogue.js";
import { priceList, savePrice, quotePrice, publicPrice } from "../src/lib/billing/prices.js";
import { paymentSettings, savePayments } from "../src/lib/billing/settings.js";
import { euros, parseEuros } from "../src/lib/billing/money.js";
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { paidThrough, hasPlus } from "../src/lib/billing/access.js";
import { billingEvent, checkout, reconcile } from "../src/lib/billing/stripe.js";
import { start, owned } from "../src/lib/learning/attempts.js";
const longerRates = {
  quarterly: { juniors: 999, plus: 1499, teacher: 3499 },
  annual: { juniors: 3499, plus: 4999, teacher: 11999 },
};
const now = Math.floor(Date.now() / 1000);
const price = {
  id: "price_test",
  product: "prod_test",
  currency: "eur",
  unit_amount: 599,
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
  amount_paid: 599,
  currency: "eur",
  parent: { subscription_details: { subscription: "sub" } },
  lines: {
    data: [
      {
        amount: 599,
        parent: { subscription_item_details: { subscription_item: "item", proration: false } },
        pricing: { price_details: { price: "price_test" } },
        period: { end: now + 86400 },
      },
    ],
  },
};
let user, client;
beforeEach(async () => {
  globalThis.__politestTestAdapter = testStore({ payments: true });
  Object.assign(process.env, {
    STRIPE_PRICE_ID: price.id,
    STRIPE_PRODUCT_ID: price.product,
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_WEBHOOK_SECRET: "test",
    STRIPE_PORTAL_CONFIGURATION: "test",
    SMTP_URL: "smtp://127.0.0.1:1",
    SMTP_FROM: "test@example.test",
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
  const agreement = { amount: 599 };
  assert.equal(paidThrough(invoice, sub, process.env, agreement), (now + 86400) * 1000);
  for (const patch of [
    { status: "open" },
    { amount_paid: 0 },
    { currency: "usd" },
    { customer: "other" },
    { livemode: true },
    { lines: { data: [] } },
  ])
    assert.equal(paidThrough({ ...invoice, ...patch }, sub, process.env, agreement), 0);
  assert.equal(
    paidThrough(invoice, sub, { ...process.env, STRIPE_PRICE_ID: "wrong" }, agreement),
    0,
  );
  assert.equal(
    paidThrough(invoice, sub, { ...process.env, STRIPE_PRODUCT_ID: "wrong" }, agreement),
    0,
  );
});
test("verified accounts only, concurrent checkout, no access on redirect, event replay, cancellation and expiry", async () => {
  await assert.rejects(checkout({ ...user, verifiedAt: null }, client));
  const starts = await Promise.allSettled([
    checkout(user, client, { amount: 599, version: 0 }),
    checkout(user, client, { amount: 599, version: 0 }),
  ]);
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

const admin = { role: "admin", _id: "staff" };
const code = { kind: "code", version: 0, code: "TRIAL42", amount: 199, active: true };

test("payments off preserves Plus overrides and blocks standard users and checkout", async () => {
  globalThis.__politestTestAdapter = testStore();
  assert.equal((await paymentSettings()).enabled, false);
  const input = { mode: "lesson", stage: "easy", topic: "g05" };
  const premium = (await readPublished()).papers.find((item) => item.access === "plus");
  const paper = { mode: "paper", slug: premium.slug };
  const student = { ...user, role: "student", active: true };
  const plus = { ...student, tierOverride: "plus" };
  for (const task of [input, paper]) {
    await assert.rejects(start(task, "guest:free"), { status: 403 });
    await assert.rejects(start(task, student._id, student), { status: 403 });
    const attempt = await start(task, plus._id, plus);
    assert.ok(attempt.questions.length);
    await assert.rejects(owned(attempt.id, student._id, student), { status: 403 });
  }
  await start({ ...input, topic: "g01" }, "guest:free");
  const settings = { mode: "test", version: 0, enabled: true, confirmed: true };
  await assert.rejects(checkout(user, client, await quotePrice()), { status: 409 });
  await assert.rejects(savePayments(student, settings), { status: 403 });
  await assert.rejects(savePayments(admin, { ...settings, confirmed: false }), { status: 409 });
  await assert.rejects(savePayments(admin, { ...settings, mode: "live" }), { status: 409 });
  const key = process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  await assert.rejects(savePayments(admin, settings), { status: 409 });
  process.env.STRIPE_WEBHOOK_SECRET = key;
  await savePayments(admin, settings);
  await assert.rejects(savePayments(admin, settings), { status: 409 });
  await assert.rejects(start(input, student._id, student), { status: 403 });
  await savePayments(admin, { ...settings, enabled: false, version: 1 });
  assert.ok(await start(input, plus._id, plus));
});

test("legacy default migrates without changing coupons or overriding a new admin price", async () => {
  const oldList = await priceList();
  oldList.amount = 299;
  oldList.codes = [code];
  const saved = await store().save("settings", oldList, 0);
  assert.equal((await quotePrice()).amount, 599);
  assert.equal((await quotePrice(code.code)).amount, code.amount);
  await savePrice(admin, { kind: "base", amount: 299, version: saved.v });
  assert.equal((await quotePrice()).amount, 299);
});

test("admin rules are versioned, dated and keep codes private", async () => {
  assert.equal(parseEuros("1,99"), 199);
  assert.equal(parseEuros("1.9"), 190);
  assert.equal(parseEuros("1.999"), null);
  assert.equal(euros(199), "1,99 €");
  await assert.rejects(savePrice({ role: "billing" }, code), { status: 403 });
  for (const amount of [-1, 0, 1.99, 599, 600, "199"]) {
    await assert.rejects(savePrice(admin, { ...code, amount }), { status: 422 });
  }
  await savePrice(admin, code);
  const quote = await quotePrice(" trial42 ");
  assert.equal(quote.amount, 199);
  assert.deepEqual(await publicPrice(), {
    ...longerRates,
    amount: 599,
    juniors: 399,
    teacher: 1299,
    version: 1,
  });
  await assert.rejects(savePrice(admin, code), { status: 409 });
  await assert.rejects(savePrice(admin, { kind: "base", amount: 190, version: 1 }), {
    status: 422,
  });
  await assert.rejects(checkout(user, client, { ...quote, amount: 150 }), { status: 409 });
  await assert.rejects(checkout(user, client, { ...quote, code: "" }), { status: 409 });
  await savePrice(admin, { ...code, version: 1, amount: 179 });
  await assert.rejects(checkout(user, client, quote), { status: 409 });
  await savePrice(admin, { ...code, version: 2, active: false });
  await assert.rejects(quotePrice(code.code), { status: 422 });
  await savePrice(admin, { kind: "base", amount: 349, version: 3 });
  assert.equal((await quotePrice()).amount, 349);
  const list = await priceList();
  assert.equal(list.history.length, 4);
  assert.ok(list.history.every((change) => change.created > 0 && change.actor === admin._id));
});

test("a code is credited once after an exact paid invoice and survives changes and renewals", async () => {
  await savePrice(admin, code);
  const promo = { ...price, id: "price_promo", unit_amount: 199 };
  client.prices.create = async (request) => {
    assert.equal(request.unit_amount, 199);
    assert.equal(request.recurring.interval, "month");
    return promo;
  };
  client.checkout.sessions.create = async (request) => {
    assert.deepEqual(request.line_items, [{ price: promo.id, quantity: 1 }]);
    return { id: "cs_discount", url: "https://checkout.stripe.test", livemode: false };
  };
  await checkout(user, client, await quotePrice(code.code));
  const pending = await store().get("users", user._id);
  assert.equal(pending.billing.redemptions, undefined);
  await savePrice(admin, { ...code, version: 1, active: false });
  const item = { ...sub.items.data[0], price: promo };
  client.subscriptions.retrieve = async () => ({ ...sub, items: { data: [item] } });
  const unpaid = await reconcile(pending, client);
  assert.equal(hasPlus(unpaid), false);
  assert.equal(unpaid.billing.redemptions, undefined);
  const discounted = structuredClone(invoice);
  discounted.amount_paid = 199;
  discounted.lines.data[0].amount = 199;
  discounted.lines.data[0].pricing.price_details.price = promo.id;
  client.invoices.list = async () => ({ data: [discounted] });
  const paid = await reconcile(unpaid, client);
  assert.equal(hasPlus(paid), true);
  assert.equal(paid.billing.pending, null);
  assert.equal(paid.billing.redemptions[0].code, code.code);
  assert.equal(paid.billing.redemptions[0].amount, 199);
  const renewed = await reconcile(paid, client);
  assert.equal(renewed.billing.redemptions.length, 1);
  assert.ok(hasPlus(renewed));
});

test("gross income only records verified live invoice payments once, at settlement", async () => {
  const { recordReceipts } = await import("../src/lib/billing/report.js");
  const plan = { ...sub, livemode: true };
  const receipt = { ...invoice, livemode: true, status_transitions: { paid_at: now } };
  const cfg = { ...process.env, STRIPE_SECRET_KEY: "sk_live_fixture" };
  const batch = [
    receipt,
    { ...receipt, id: "test-mode", livemode: false },
    { ...receipt, id: "wrong", amount_paid: 1299 },
    { ...receipt, id: "no-date", status_transitions: {} },
    { ...receipt, id: "failed", status: "open" },
  ];
  for (let n = 0; n < 2; n++) await recordReceipts(user, plan, batch, { amount: 599 }, cfg);
  const rows = await store().list("receipts");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 599);
  assert.equal(rows[0].created, now * 1000);
});

test("a plan switch keeps the same subscription and grants Juniors only on the new paid invoice", async () => {
  const { changePlan } = await import("../src/lib/billing/stripe.js");
  const { membership } = await import("../src/lib/billing/access.js");
  const active = await store().save(
    "users",
    {
      ...user,
      role: "student",
      active: true,
      billing: {
        customer: "cus",
        status: "active",
        subscription: sub.id,
        verified: true,
        live: false,
        product: price.product,
        price: price.id,
        paidThrough: (now + 86400) * 1000,
        agreement: { price: price.id, amount: 599, plan: "plus" },
      },
    },
    user.v,
  );
  const item = { ...sub.items.data[0], current_period_end: now + 86400 };
  const target = { ...price, id: "price_junior", unit_amount: 399 };
  client.prices.create = async () => target;
  client.subscriptions.retrieve = async () => ({ ...sub, items: { data: [item] } });
  client.subscriptions.update = async (id, request) => {
    assert.equal(id, sub.id);
    assert.deepEqual(request, {
      items: [{ id: item.id, price: target.id, quantity: 1 }],
      proration_behavior: "none",
    });
    item.price = target;
  };
  const change = { plan: "juniors", amount: 399, version: 0, confirm: "yes" };
  await assert.rejects(changePlan(active, { ...change, confirm: "" }, client));
  await assert.rejects(changePlan(active, { ...change, amount: 100 }, client));
  await assert.rejects(changePlan(active, { ...change, plan: "teacher", amount: 1299 }, client));
  await assert.rejects(changePlan(active, { ...change, term: "annual", amount: 3499 }, client), {
    status: 409,
  });
  await changePlan(active, change, client);
  const pending = await reconcile(await store().get("users", user._id), client);
  assert.equal(membership(pending), "plus");
  await assert.rejects(changePlan(pending, change, client));
  const next = structuredClone(invoice);
  next.amount_paid = next.lines.data[0].amount = 399;
  next.lines.data[0].pricing.price_details.price = target.id;
  next.lines.data[0].period.end += 30 * 86400;
  client.invoices.list = async () => ({ data: [next, invoice] });
  const updated = await reconcile(pending, client);
  assert.equal(membership(updated), "juniors");
  assert.equal(updated.billing.nextPlan, null);
});

test("saving all monthly rates is atomic, permission checked and versioned", async () => {
  await savePrice(admin, code);
  const prices = { juniors: 375, plus: 515, teacher: 925 };
  const input = { kind: "plans", prices, version: 1 };
  await assert.rejects(savePrice({ role: "editor" }, input), { status: 403 });
  for (const invalid of [
    { plus: 199 },
    { teacher: 49 },
    { juniors: 260.5 },
    { teacher: undefined },
  ]) {
    await assert.rejects(savePrice(admin, { ...input, prices: { ...prices, ...invalid } }), {
      status: 422,
    });
  }
  assert.equal((await publicPrice()).version, 1);
  await savePrice(admin, input);
  await assert.rejects(savePrice(admin, input), { status: 409 });
  assert.deepEqual(await publicPrice(), {
    ...longerRates,
    juniors: 375,
    amount: 515,
    teacher: 925,
    version: 2,
  });
  assert.equal((await quotePrice(code.code)).amount, code.amount);
  assert.deepEqual(
    (await priceList()).history
      .slice(0, 3)
      .map((row) => row.plan)
      .sort(),
    Object.keys(prices),
  );
});

for (const plan of ["juniors", "plus", "teacher"]) {
  for (const [term, recurring] of Object.entries({
    monthly: { interval: "month", interval_count: 1 },
    quarterly: { interval: "month", interval_count: 3 },
    annual: { interval: "year", interval_count: 1 },
  })) {
    test(
      plan + " " + term + " verifies the invoice and retains access after repricing",
      async () => {
        const { membership } = await import("../src/lib/billing/access.js");
        const prices = { juniors: 319, plus: 475, teacher: 999, ...structuredClone(longerRates) };
        const rates = term === "monthly" ? prices : prices[term];
        const actor = await store().save(
          "users",
          { ...user, active: true, role: "student" },
          user.v,
        );
        await savePrice(admin, { kind: "plans", prices, version: 0 });
        const quote = { plan, term, amount: rates[plan], version: 1, eligible: "yes" };
        const target = { ...price, id: "price_" + plan, recurring, unit_amount: quote.amount };
        await assert.rejects(checkout(actor, client, { ...quote, version: 0 }), { status: 409 });
        await assert.rejects(checkout(actor, client, { ...quote, amount: 100 }), { status: 409 });
        client.prices.create = async (payload) => {
          assert.equal(payload.unit_amount, quote.amount);
          assert.equal(payload.currency, "eur");
          assert.deepEqual(payload.recurring, recurring);
          return target;
        };
        client.checkout.sessions.create = async (payload) => {
          assert.deepEqual(payload.line_items, [{ price: target.id, quantity: 1 }]);
          return { id: "cs_" + plan, url: "https://checkout.stripe.test", livemode: false };
        };
        await checkout(actor, client, quote);
        const pending = await store().get("users", actor._id);
        assert.equal(pending.billing.pendingPlan.plan, plan);
        assert.equal(pending.billing.pendingPlan.term, term);
        rates[plan] += 100;
        await savePrice(admin, {
          kind: "plans",
          prices,
          version: 1,
        });
        const item = { ...sub.items.data[0], price: target };
        client.subscriptions.retrieve = async () => ({ ...sub, items: { data: [item] } });
        const receipt = structuredClone(invoice);
        receipt.amount_paid = receipt.lines.data[0].amount = quote.amount;
        receipt.lines.data[0].pricing.price_details.price = target.id;
        client.invoices.list = async () => ({ data: [receipt] });
        const paid = await reconcile(pending, client);
        assert.equal(membership(paid), plan);
        assert.equal(paid.billing.agreement.amount, quote.amount);
        assert.equal(paid.billing.agreement.term, term);
        const wrong = { ...target, recurring: { interval: "month", interval_count: 2 } };
        const mismatch = { ...sub, items: { data: [{ ...item, price: wrong }] } };
        assert.equal(paidThrough(receipt, mismatch, process.env, paid.billing.agreement), 0);
      },
    );
  }
}

test("new terms reject invalid periods, monthly codes, bad rates and disabled checkout", async () => {
  const quote = { plan: "plus", amount: 1499, term: "quarterly", version: 0 };
  await assert.rejects(checkout(user, client, { ...quote, term: "weekly" }), { status: 422 });
  await assert.rejects(checkout(user, client, { ...quote, amount: 599 }), { status: 409 });
  const prices = { juniors: 399, plus: 599, teacher: 1299, ...longerRates };
  for (const annual of [null, {}, { ...prices.annual, plus: 1.5 }]) {
    await assert.rejects(
      savePrice(admin, { kind: "plans", prices: { ...prices, annual }, version: 0 }),
      { status: 422 },
    );
  }
  await savePrice(admin, code);
  await assert.rejects(
    checkout(user, client, { ...quote, code: code.code, amount: code.amount, version: 1 }),
    { status: 422 },
  );
  await savePayments(admin, { mode: "test", enabled: false, version: 1 });
  for (const [term, rates] of Object.entries(longerRates)) {
    await assert.rejects(
      checkout(user, client, { plan: "plus", term, amount: rates.plus, version: 1 }),
      { status: 409 },
    );
  }
  assert.equal((await store().get("users", user._id)).billing.pending, undefined);
});
