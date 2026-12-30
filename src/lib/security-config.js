import { providerDomain } from "./deployment.js";
import { requiresSiteAccess } from "./preview-access.js";

export function launchSecurity(env) {
  const issues = [];
  if (
    !URL.canParse(env.NEXT_PUBLIC_SITE_URL) ||
    new URL(env.NEXT_PUBLIC_SITE_URL).protocol !== "https:"
  )
    issues.push("Origen HTTPS");
  else {
    const url = new URL(env.NEXT_PUBLIC_SITE_URL);
    if (providerDomain(url.hostname) || url.origin + "/" !== url.href)
      issues.push("Dominio propio sin ruta");
  }
  if (requiresSiteAccess(env)) issues.push("Acceso privado");
  if (env.PASSLY_MAINTENANCE === "1") issues.push("Modo de mantenimiento");
  const secrets = ["AUTH_SECRET", "CRON_SECRET"];
  for (const key of secrets) {
    const value = env[key] || "";
    if (value.length < 32 || new Set(value).size < 12) issues.push(key);
  }
  if (env.AUTH_SECRET && env.AUTH_SECRET === env.CRON_SECRET) issues.push("Separar los secretos");
  if (env.PASSLY_TEST_REGISTRATION_ORIGIN) issues.push("Registro de prueba");
  if (env.RATE_LIMIT_STORE === "memory") issues.push("Límites compartidos");
  if (env.POLITEST_DEMO === "1" || env.POLITEST_DISABLE_EXTERNAL === "1")
    issues.push("Modo de prueba");
  if (Object.keys(env).some((key) => key.startsWith("SEED_ADMIN_") && env[key]))
    issues.push("Retirar las credenciales iniciales");
  if (
    Object.keys(env).some(
      (key) =>
        /^NEXT_PUBLIC_.*(SECRET|PASSWORD|TOKEN|PRIVATE|MONGODB|API_KEY)/.test(key) && env[key],
    )
  )
    issues.push("Retirar credenciales públicas");
  if (env.PASSLY_SECURITY_EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.PASSLY_SECURITY_EMAIL))
    issues.push("Destinatario de seguridad");
  if (!env.MONGODB_URI || !URL.canParse(env.MONGODB_URI)) issues.push("MongoDB");
  else {
    const uri = new URL(env.MONGODB_URI);
    const flags = new URLSearchParams(uri.search.toLowerCase());
    if (
      (uri.protocol !== "mongodb+srv:" && flags.get("tls") !== "true") ||
      ["tls", "ssl"].some((key) => flags.get(key) === "false") ||
      ["tlsinsecure", "tlsallowinvalidcertificates", "tlsallowinvalidhostnames"].some(
        (key) => flags.get(key) === "true",
      )
    )
      issues.push("TLS de MongoDB");
  }
  return issues;
}
