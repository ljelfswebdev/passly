import { securityAlert } from "@/lib/security-alerts";
import { readLimitedText, RequestError } from "@/lib/request-security";
import { json } from "@/lib/api";
import { signingSecret } from "@/lib/billing/stripe-setup";
import { billingEvent, stripeClient } from "@/lib/billing/stripe";
export async function POST(request) {
  const sig = request.headers.get("stripe-signature");
  if (!sig) return json({ ok: false }, 400);
  let raw;
  try {
    raw = await readLimitedText(request, 1000000);
  } catch (error) {
    return json({ ok: false }, error instanceof RequestError ? error.status : 400);
  }
  let stripe, event, secret;
  try {
    stripe = await stripeClient();
    secret = await signingSecret();
  } catch {
    return json({ ok: false }, 503);
  }
  try {
    event = stripe.webhooks.constructEvent(raw, sig, secret);
  } catch {
    return json({ ok: false }, 400);
  }
  try {
    await billingEvent(event, stripe);
    return json({ ok: true });
  } catch {
    console.error("Passly · stripe_event_failed");
    await securityAlert("stripe.webhook");
    return json({ ok: false }, 503);
  }
}
