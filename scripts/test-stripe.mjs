import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import dotenv from "dotenv";
import { plans, terms } from "../src/lib/billing/terms.js";
import { checkoutParameters } from "../src/lib/billing/stripe.js";
import {
  completePriceIds,
  configuredPrice,
  newStripeClient,
  validPrice,
} from "../src/lib/billing/stripe-setup.js";

// This opt-in check never opens a browser, supplies a payment method or uses MongoDB.
export async function testSandbox(stripe = undefined) {
  if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") || !completePriceIds()) {
    throw new Error("A Stripe sandbox key and nine sandbox price IDs are required.");
  }
  const client = stripe || (await newStripeClient());
  const checked = [];
  for (const plan of plans) {
    let product;
    for (const term of terms) {
      const id = configuredPrice(plan, term);
      const label = plan + " · " + term;
      const price = await client.prices.retrieve(id, { expand: ["product"] });
      product ??= price.product?.id;
      if (
        price.id !== id ||
        !product ||
        price.product?.id !== product ||
        !price.product.active ||
        !Number.isSafeInteger(price.unit_amount) ||
        !validPrice(price, term)
      )
        throw new Error("Invalid sandbox price for " + label);
      // Without an existing customer, subscription Checkout creates one only at completion.
      const params = checkoutParameters(undefined, "sandbox-" + randomUUID(), id);
      const session = await client.checkout.sessions.create(params);
      try {
        if (
          session.livemode !== false ||
          session.mode !== "subscription" ||
          session.status !== "open" ||
          !session.url ||
          session.currency !== "eur" ||
          session.amount_total !== price.unit_amount
        )
          throw new Error("Unexpected Checkout result for " + label);
      } finally {
        if (session.livemode === false) {
          const expired = await client.checkout.sessions.expire(session.id);
          if (expired.status !== "expired") throw new Error("Unable to expire " + label);
        }
      }
      checked.push(label + " · EUR " + (price.unit_amount / 100).toFixed(2));
    }
  }
  return checked;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  dotenv.config({ path: [".env.local", ".env"], quiet: true });
  try {
    const checked = await testSandbox();
    for (const line of checked) console.log(line);
    console.log("Nine sandbox Checkout sessions created and expired. No payment submitted.");
  } catch (error) {
    // Stripe error messages can contain key fragments, IDs and request URLs.
    console.error(
      error.type || error.name !== "Error"
        ? "Stripe sandbox check failed. Review the Stripe request log."
        : error.message,
    );
    process.exitCode = 1;
  }
}
