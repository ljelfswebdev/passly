import { netlifyContext, productionDeployment } from "../deployment.js";
import { mailReady } from "../mail.js";

export function connections(env = process.env) {
  const live =
    productionDeployment(env) && env.POLITEST_DISABLE_EXTERNAL !== "1" && env.POLITEST_DEMO !== "1";
  return {
    live,
    ai: live && Boolean(env.PASSLY_MARKETING_OPENAI_KEY),
    cron: live && (env.CRON_SECRET?.length || 0) >= (netlifyContext(env) ? 32 : 12),
    mail: live && mailReady(env),
    instagram:
      live &&
      Boolean(env.PASSLY_INSTAGRAM_TOKEN) &&
      /^\d+$/.test(env.PASSLY_INSTAGRAM_USER_ID || "") &&
      URL.canParse(env.NEXT_PUBLIC_SITE_URL) &&
      new URL(env.NEXT_PUBLIC_SITE_URL).protocol === "https:",
  };
}
