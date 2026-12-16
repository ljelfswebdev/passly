import test from "node:test";
import assert from "node:assert/strict";
import { testStore } from "./adapter.js";
import { store } from "../src/lib/db.js";
import { reportRange, incomeReport } from "../src/lib/billing/report.js";
test("calendar months and custom dates use inclusive Madrid days", () => {
  const moment = Date.parse("2026-03-31T22:15:00Z");
  assert.deepEqual(reportRange({}, moment), {
    period: "month",
    from: "2026-04-01",
    to: "2026-04-30",
  });
  assert.equal(reportRange({ month: "2024-02" }).to, "2024-02-29");
  assert.equal(reportRange({ period: "year", year: "2026" }).from, "2026-01-01");
  for (const pair of [
    ["2025-02-29", "2025-04-01"],
    ["2026-03-31", "2026-03-29"],
  ]) {
    assert.equal(reportRange({ period: "custom", from: pair[0], to: pair[1] }), null);
  }
});
test("only billing and admin can see paid accounts, independent of manual tiers", async () => {
  globalThis.__politestTestAdapter = testStore();
  const db = store();
  const created = Date.parse("2026-03-31T22:00:00Z");
  for (const [i, tier] of ["teacher", "plus", "auto"].entries()) {
    await db.save("users", {
      _id: String(i),
      name: "Person" + i,
      email: i + "@example.test",
      role: "student",
      created,
      active: true,
      tierOverride: tier,
    });
  }
  for (const [index, stamp] of [created - 1, created, created + 1, created + 2].entries()) {
    await db.save("receipts", {
      _id: "test" + index,
      owner: "2",
      currency: "eur",
      amount: 199,
      live: index !== 3,
      created: stamp,
      plan: "plus",
    });
  }
  const custom = reportRange({ period: "custom", from: "2026-04-01", to: "2026-04-01" });
  for (const role of ["support", "student", "editor"])
    await assert.rejects(incomeReport({ role }, custom), { status: 403 });
  const { customers, months, total } = await incomeReport({ role: "billing" }, custom);
  assert.equal(months.size, 1);
  assert.equal(total.payers.size, 1);
  assert.equal(total.students, 2);
  assert.equal(total.teachers, 1);
  assert.equal(total.amount, 398);
  assert.equal(customers[0].email, "2@example.test");
  assert.equal(customers[1].amount, 0);
  const annual = await incomeReport(
    { role: "admin" },
    reportRange({ period: "year", year: "2026" }),
  );
  assert.equal(annual.months.size, 12);
  assert.equal(annual.total.amount, 597);
  assert.equal(annual.months.get("2026-03").amount, 199);
});
