import { endpoint } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deliver, supportAvailable } from "@/lib/mail";
import { RequestError } from "@/lib/request-error";

export const POST = endpoint(
  async ({ user, body }) => {
    requireUser(user);
    if (!user.verifiedAt) throw new RequestError("Verifica tu correo antes de escribirnos.", 403);
    const text = typeof body.message === "string" ? body.message.trim() : "";
    if (text.length < 8 || text.length > 2000)
      throw new RequestError("Escribe entre 8 y 2.000 caracteres.");
    if (!supportAvailable()) throw new RequestError("El envío de correo no está disponible.", 503);
    await deliver({
      to: process.env.CONTACT_RECIPIENT_EMAIL,
      subject: "Consulta de soporte",
      replyTo: user.email,
      text: "Consulta de " + user.email + "\n\n" + text,
    });
    return { message: "Hemos recibido tu consulta. Te responderemos por correo." };
  },
  { group: "support", limit: 3 },
);
