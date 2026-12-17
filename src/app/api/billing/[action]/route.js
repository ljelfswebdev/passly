import { endpoint } from "@/lib/api";
import { quotePrice } from "@/lib/billing/prices";
import { paymentSettings } from "@/lib/billing/settings";
import { requireUser } from "@/lib/auth";
import { changePlan, checkout, portal, reconcile, stripeClient } from "@/lib/billing/stripe";
import { hasPaidPlus } from "@/lib/billing/access";
import { RequestError } from "@/lib/request-error";
export const POST = endpoint(
  async ({ user, params, body }) => {
    requireUser(user);
    if (params.action === "quote") {
      const settings = await paymentSettings();
      if (!settings.enabled || !settings.ready || !user.verifiedAt)
        throw new RequestError("Acceso restringido.", 403);
      return quotePrice(body.code);
    }
    if (params.action === "change") return changePlan(user, body);
    if (params.action === "checkout") return checkout(user, undefined, body);
    if (params.action === "portal") return portal(user, body.cancel === true);
    if (params.action === "status") {
      const u = user.billing?.customer ? await reconcile(user, await stripeClient()) : user;
      return { active: hasPaidPlus(u), pending: !!u.billing?.pending };
    }
    if (params.action === "abandon" && user.billing?.pending) {
      const client = await stripeClient();
      const s = await client.checkout.sessions.retrieve(user.billing.pending);
      if (
        s.status === "open" &&
        s.client_reference_id === user._id &&
        s.customer === user.billing.customer
      )
        await client.checkout.sessions.expire(s.id);
      await reconcile(user, client);
      return { next: "/mi-cuenta/suscripcion" };
    }
    throw new RequestError("Acción no válida.", 404);
  },
  { group: "billing", limit: 25 },
);
