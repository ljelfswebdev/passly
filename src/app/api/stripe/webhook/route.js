import { json } from "@/lib/api";
import { billingEvent, stripeClient } from "@/lib/billing/stripe";
export async function POST(request) {
  const sig = request.headers.get("stripe-signature");
  if (!sig || Number(request.headers.get("content-length")) > 1000000)
    return json({ ok: false }, 400);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 1000000) return json({ ok: false }, 413);
  let stripe, event;
  try {
    stripe = await stripeClient();
    event = stripe.webhooks.constructEvent(raw, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return json({ ok: false }, 400);
  }
  try {
    await billingEvent(event, stripe);
    return json({ ok: true });
  } catch {
    return json({ ok: false }, 503);
  }
}
