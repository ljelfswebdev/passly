import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { canUseAccount, testRegistrationOpen } from "../src/lib/auth.js";
import { productionDeployment } from "../src/lib/deployment.js";
import { connections } from "../src/lib/marketing/connections.js";
import { requiresSiteAccess } from "../src/lib/preview-access.js";
import { launchSecurity } from "../src/lib/security-config.js";
import { scheduledRequest } from "../src/lib/scheduled-request.js";
import { billingReady } from "../src/lib/billing/settings.js";
import { assertTrustedMutation } from "../src/lib/request-security.js";
import billing from "../netlify/functions/billing-reconcile.mjs";
import marketing from "../netlify/functions/marketing-daily.mjs";

const site = "https://passly.example.test";
const production = {
  NETLIFY: "true",
  CONTEXT: "production",
  NEXT_PUBLIC_SITE_URL: site,
  URL: site,
  CRON_SECRET: randomBytes(32).toString("hex"),
};

test("Netlify builds preserve production controls and keep previews private", () => {
  assert.equal(productionDeployment(production), true);
  assert.equal(requiresSiteAccess(production, "passly.example.test"), false);
  assert.equal(requiresSiteAccess(production, "passly.netlify.app"), true);
  assert.equal(requiresSiteAccess({}, "branch--passly.netlify.app"), true);
  assert.equal(connections(production).live, true);
  assert.equal(connections(production).cron, true);
  assert.equal(connections({ ...production, CRON_SECRET: "too-short-for-netlify" }).cron, false);
  assert.equal(canUseAccount({ role: "student" }, production), false);
  assert.equal(testRegistrationOpen(production), false);
  for (const context of ["deploy-preview", "branch-deploy", "dev", ""]) {
    const env = { ...production, CONTEXT: context };
    assert.equal(productionDeployment(env), false);
    assert.equal(requiresSiteAccess(env), true);
    assert.equal(connections(env).live, false);
  }
  for (const settings of [
    { SITE_ACCESS_REQUIRED: "1" },
    { PASSLY_MAINTENANCE: "1" },
    { NEXT_PUBLIC_SITE_URL: "https://example.netlify.app" },
  ]) {
    const config = {
      ...production,
      AUTH_SECRET: randomBytes(32).toString("hex"),
      MONGODB_URI: "mongodb+srv://example.test",
    };
    assert.deepEqual(launchSecurity(config), []);
    assert.equal(launchSecurity({ ...config, ...settings }).length, 1);
  }
});

test("compiled Netlify context applies even without build variables in functions", (t) => {
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = {
    NODE_ENV: "production",
    PASSLY_NETLIFY_CONTEXT: "production",
    NEXT_PUBLIC_SITE_URL: site,
    SITE_ID: "test",
    SITE_NAME: "sample",
    POLITEST_LIVE: "yes",
    STRIPE_SECRET_KEY: "sk_live_fixture",
    STRIPE_PRICE_ID: "price",
    STRIPE_PRODUCT_ID: "product",
    STRIPE_WEBHOOK_SECRET: "test",
    STRIPE_PORTAL_CONFIGURATION: "test",
    RESEND_API_KEY: "fixture",
    RESEND_FROM_EMAIL: "team@example.test",
  };
  assert.equal(billingReady(), true);
  assert.equal(canUseAccount({}), false);
  const origin = "https://other.example.test";
  assert.throws(
    () =>
      assertTrustedMutation(
        new Request(origin, { headers: { origin, host: new URL(origin).host } }),
      ),
    { status: 403 },
  );
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.netlify.app";
  assert.equal(billingReady(), false);
  process.env.NEXT_PUBLIC_SITE_URL = site;
  process.env.PASSLY_NETLIFY_CONTEXT = "deploy-preview";
  assert.equal(billingReady(), false);
  assert.equal(requiresSiteAccess(process.env), true);
});

test("both scheduled functions call only the expected origin and surface job failures", async (t) => {
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = { ...production };
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, site);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.authorization, "Bearer " + production.CRON_SECRET);
    paths.push(url.pathname);
    return Response.json({ ok: true });
  });
  await billing();
  await marketing();
  assert.deepEqual(paths, ["/api/billing/reconcile", "/api/marketing/daily"]);
  for (const override of [
    { URL: "https://other.example.test" },
    { CRON_SECRET: "short" },
    { URL: "http://passly.example.test" },
  ]) {
    await assert.rejects(
      scheduledRequest(paths[0], { ...production, ...override }),
      /configuration/,
    );
  }
  await assert.rejects(scheduledRequest("//other.example.test", production), /configuration/);
  await scheduledRequest(paths[0], { ...production, POLITEST_DISABLE_EXTERNAL: "1" });
  assert.equal(paths.length, 2);
  await assert.rejects(
    scheduledRequest(paths[1], production, async () => new Response(null, { status: 503 })),
    /503/,
  );
});
