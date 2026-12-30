import { providerDomain } from "./deployment.js";

// Only send the scheduler credential to this site's configured custom origin.
// The Netlify runtime supplies URL independently of the application's configuration.
export async function scheduledRequest(path, env = process.env, send = fetch) {
  if (
    env.POLITEST_DISABLE_EXTERNAL === "1" ||
    env.POLITEST_DEMO === "1" ||
    env.PASSLY_MAINTENANCE === "1"
  )
    return;
  const site = new URL(env.URL);
  const origin = new URL(env.NEXT_PUBLIC_SITE_URL);
  if (
    site.protocol !== "https:" ||
    site.origin !== origin.origin ||
    providerDomain(site.hostname) ||
    !["/api/billing/reconcile", "/api/marketing/daily"].includes(path) ||
    (env.CRON_SECRET?.length || 0) < 32
  ) {
    throw new Error("Passly scheduled job configuration incomplete");
  }
  const response = await send(new URL(path, site.origin), {
    headers: { authorization: "Bearer " + env.CRON_SECRET },
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Passly scheduled job failed: " + response.status);
  }
}
