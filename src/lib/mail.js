import { RequestError } from "./request-error.js";

// Keep API tokens and recipient addresses on the server.
export function mailProvider(env = process.env) {
  if (env.POLITEST_DEMO === "1" || env.POLITEST_DISABLE_EXTERNAL === "1") return null;
  if (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL) return "Resend";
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
