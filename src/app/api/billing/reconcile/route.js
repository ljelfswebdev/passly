import { securityAlert } from "@/lib/security-alerts";
import { json } from "@/lib/api";
import { constantMatch } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { stripeClient, reconcile } from "@/lib/billing/stripe";
export const maxDuration = 200;
export const dynamic = "force-dynamic";
export async function POST(req) {
  if (
    !process.env.CRON_SECRET ||
    process.env.CRON_SECRET.length < 16 ||
    !constantMatch(req.headers.get("authorization"), "Bearer " + process.env.CRON_SECRET)
  )
    return json({ ok: false }, 403);
  if (!process.env.STRIPE_SECRET_KEY) return json({ skipped: true });
  try {
    return await run();
  } catch {
    console.error("Passly · billing_reconciliation_unavailable");
    await securityAlert("stripe.reconcile");
    return json({ ok: false }, 503);
  }
}

async function run() {
  const client = await stripeClient(),
    m = await dbConnect();
  let checked = 0,
    failed = 0;
  for await (const u of m.connection.db
    .collection("users")
    .find({ "billing.customer": { $exists: true } })) {
    try {
      await reconcile(u, client);
      checked++;
    } catch {
      failed++;
    }
  }
  if (failed) {
    console.error("Passly · billing_reconciliation_failed", failed);
    await securityAlert("stripe.reconcile");
  }
  return json({ checked, failed }, failed ? 503 : 200);
}

export function GET(req) {
  if (req.method !== "GET") return json({ ok: false }, 405);
  return POST(req);
}
