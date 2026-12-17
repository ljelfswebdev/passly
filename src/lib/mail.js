import { RequestError } from "./request-error.js";

// Keep API tokens and recipient addresses on the server.
export function mailProvider(env = process.env) {
  if (env.POLITEST_DEMO === "1" || env.POLITEST_DISABLE_EXTERNAL === "1") return null;
  if (
    env.RESEND_API_KEY &&
    env.RESEND_FROM_EMAIL &&
    !/@your-domain\.es>?\s*$/i.test(env.RESEND_FROM_EMAIL)
  ) {
    return "Resend";
  }
  if (env.SMTP_URL && env.SMTP_FROM) return "SMTP";
  return null;
}
// Resend's test sender can reach the owner's inbox only.
export function mailReady(env = process.env) {
  const provider = mailProvider(env);
  if (provider === "Resend") return !/@resend\.dev>?\s*$/i.test(env.RESEND_FROM_EMAIL);
  return Boolean(provider);
}
export function supportAvailable(env = process.env) {
  return !!(mailProvider(env) && env.CONTACT_RECIPIENT_EMAIL);
}
// The desktop launcher keeps external integrations disabled. Its explicit
// contact opt-in is limited to the Resend sandbox and the configured inbox.
export function deliverContact(message, env = process.env, send = fetch) {
  const localContact =
    env.POLITEST_DISABLE_EXTERNAL === "1" &&
    env.PASSLY_LOCAL_CONTACT === "1" &&
    env.POLITEST_DEMO !== "1" &&
    !env.VERCEL_ENV &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(env.NEXT_PUBLIC_SITE_URL) &&
    env.RESEND_API_KEY &&
    /^(?:[^<>\r\n]+<onboarding@resend\.dev>|onboarding@resend\.dev)$/i.test(
      env.RESEND_FROM_EMAIL,
    ) &&
    message.to === (env.FORM_NOTIFICATION_EMAIL || env.CONTACT_RECIPIENT_EMAIL);
  const config = localContact ? { ...env, POLITEST_DISABLE_EXTERNAL: "0" } : env;
  return deliver(message, config, send);
}

export async function deliver({ to, subject, text, replyTo }, env = process.env, send = fetch) {
  const provider = mailProvider(env);
  if (!provider) return false;
  if (!to || [to, subject, replyTo].filter(Boolean).some((value) => /[\r\n]/.test(value)))
    throw new RequestError("Comprueba los datos del mensaje.");
  const title = "Passly · " + subject;
  try {
    if (provider === "Resend") {
      const response = await send("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "User-Agent": "Passly/1.0",
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          from: env.RESEND_FROM_EMAIL,
          to: [to],
          subject: title,
          text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      });
      if (!response.ok || !(await response.json()).id) throw new Error("Resend delivery failed");
    } else {
      const { default: nodemailer } = await import("nodemailer");
      const transport = nodemailer.createTransport(env.SMTP_URL);
      await transport.sendMail({ from: env.SMTP_FROM, to, subject: title, text, replyTo });
    }
    return true;
  } catch {
    throw new RequestError("No se pudo enviar el correo. Inténtalo de nuevo más tarde.", 502);
  }
}
export function mail(to, subject, text) {
  return deliver({ to, subject, text });
}
