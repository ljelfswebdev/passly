import { productionDeployment } from "./deployment.js";
import { store } from "./db.js";
import { mail, mailReady } from "./mail.js";
import { rateLimit } from "./rate-limit.js";

const topics = {
  "account.login": "Intentos reiterados de acceso a una cuenta",
  "account.reauth": "Intentos reiterados de confirmar una contraseña",
  "class.join": "Intentos reiterados de acceso a una clase",
  export: "Límite de exportaciones alcanzado",
  "admin.role": "Cambio de permisos del equipo",
  "admin.tier": "Cambio manual de acceso",
  "admin.payments": "Cambio en la activación de pagos",
  "admin.prices": "Cambio de tarifas o descuentos",
  "admin.backup": "Exportación del catálogo completo",
  "stripe.webhook": "Error al procesar un aviso de Stripe",
  "stripe.reconcile": "Error al conciliar las suscripciones",
};

// Bound notification volume across workers and keep all account details out of mail.
export async function securityAlert(event) {
  if (!Object.hasOwn(topics, event) || !mailReady() || !productionDeployment()) return;
  try {
    const result = await rateLimit({ key: "alert:" + event, limit: 1, windowMs: 900000 });
    if (!result.allowed) return;
    let inbox = process.env.PASSLY_SECURITY_EMAIL;
    if (!inbox) {
      const admins = await store().list("users", { role: "admin", active: true }, "created", 0, {
        email: 1,
        verifiedAt: 1,
      });
      const owner = admins.filter((admin) => admin.verifiedAt).at(-1);
      inbox = owner?.email;
    }
    if (!inbox) {
      console.error("Passly · security_recipient_missing");
      return;
    }
    await mail(
      inbox,
      "Aviso de seguridad",
      topics[event] +
        ". Revisa el registro de seguridad de Passly. Hora UTC " +
        new Date().toISOString(),
    );
  } catch {
    console.error("Passly · security_alert_failed");
  }
}
