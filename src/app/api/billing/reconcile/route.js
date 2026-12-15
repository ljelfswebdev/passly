import { json } from "@/lib/api";
import { constantMatch } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { stripeClient, reconcile } from "@/lib/billing/stripe";
export async function POST(req) {
  if (
    !process.env.CRON_SECRET ||
    !constantMatch(req.headers.get("authorization"), "Bearer " + process.env.CRON_SECRET)
  )
    return json({ ok: false }, 403);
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
  return json({ checked, failed }, failed ? 503 : 200);
}
