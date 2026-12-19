import assert from "node:assert/strict";
import test from "node:test";
import { annualIsBestValue, termSavings } from "../src/lib/billing/terms.js";
import { planComparison } from "../src/lib/billing/comparison.js";

test("free and full counts use the same catalogue and count whole exams per level", () => {
  const junior = "cambridge-starters";
  const first = "cambridge-b2-first";
  const advanced = "cambridge-c1-advanced";
  const data = {
    profiles: [junior, first, advanced].map((id) => ({ id, parts: ["Reading", "Listening"] })),
    lessons: [
      { routes: [junior], count: 280, access: "free" },
      { routes: [junior], count: 280, access: "plus" },
      { routes: [first, advanced], count: 40, access: "free" },
      { routes: [advanced], count: 100, access: "plus" },
    ],
    papers: [
      { routes: [junior], access: "free" },
      { routes: [first], mock: "01", component: 0, access: "free" },
      { routes: [first], mock: "01", component: 1, access: "free" },
      { routes: [advanced], mock: "01", component: 0, access: "free" },
      { routes: [advanced], mock: "01", component: 1, access: "plus" },
      { routes: [advanced], mock: "02", component: 0, access: "free" },
    ],
  };
  assert.deepEqual(planComparison(data, "juniors"), {
    lessons: [1, 2],
    questions: [280, 560],
    papers: [1, 1],
    exams: [0, 0],
  });
  assert.deepEqual(planComparison(data, "plus"), {
    lessons: [1, 2],
    questions: [40, 140],
    papers: [4, 5],
    exams: [1, 2],
  });
});

test("longer terms compare against the same plan's monthly total before rounding", () => {
  const rates = {
    juniors: 399,
    amount: 599,
    teacher: 1299,
    quarterly: { juniors: 999, plus: 1499, teacher: 3499 },
    annual: { juniors: 3499, plus: 4999, teacher: 11999 },
  };
  for (const [plan, term, equivalent, saved, percentage] of [
    ["juniors", "quarterly", 333, 198, 16.5],
    ["juniors", "annual", 292, 1289, 26.9],
    ["plus", "quarterly", 500, 298, 16.6],
    ["plus", "annual", 417, 2189, 30.5],
    ["teacher", "quarterly", 1166, 398, 10.2],
    ["teacher", "annual", 1000, 3589, 23],
  ]) {
    assert.deepEqual(termSavings(rates, plan, term), { equivalent, saved, percentage });
  }
  assert.equal(termSavings(rates, "plus", "monthly"), null);
  rates.amount = 500;
  rates.quarterly.plus = 1200;
  assert.deepEqual(termSavings(rates, "plus", "quarterly"), {
    equivalent: 400,
    saved: 300,
    percentage: 20,
  });
  for (const price of [1500, 1599]) {
    rates.quarterly.plus = price;
    const result = termSavings(rates, "plus", "quarterly");
    assert.equal(result.saved, 0);
    assert.equal(result.percentage, 0);
  }
});

test("annual best value requires a lower cost than both other terms over a year", () => {
  const price = {
    amount: 500,
    quarterly: { plus: 1200 },
    annual: { plus: 4799 },
  };
  assert.equal(annualIsBestValue(price, "plus"), true);
  price.annual.plus = 4800;
  assert.equal(annualIsBestValue(price, "plus"), false);
  price.annual.plus = 4801;
  assert.equal(annualIsBestValue(price, "plus"), false);
  price.quarterly.plus = 1500;
  price.amount = 400;
  assert.equal(annualIsBestValue(price, "plus"), false);
});
