import { fmt, price } from "@/lib/learning/constants";
import { hasPlus, hasPaidPlus, hasSubscription, tierOverride } from "@/lib/billing/access";
import { billingReady } from "@/lib/billing/stripe";
import { Form, Pending } from "./Forms";
import { Action, Tag } from "../ui/Shared";
export default function Billing({ user, pricing }) {
  const plus = hasPlus(user),
    b = user.billing || {},
    active = hasSubscription(user),
    paid = hasPaidPlus(user),
    tier = tierOverride(user),
    managed = tier !== "auto";
  return (
    <div className="panel grid gap-5">
      <Tag tone={plus ? "gold" : "blue"}>{plus ? "Plus" : "Gratis"}</Tag>
      <h2 className="h3">
        {plus ? pricing.plusTitle : managed ? pricing.freeTitle : "Tu suscripción"}
      </h2>
      {managed && (
        <div className="grid justify-items-start gap-3 rounded-xl bg-tint p-4">
          <strong>{plus ? "Acceso Plus de cortesía" : "Acceso gratuito asignado"}</strong>
          <p>
            {plus
              ? "El equipo de Passly te ha dado acceso a todos los temas, ejercicios y simulacros."
              : "El equipo de Passly ha limitado tu cuenta al contenido gratuito."}{" "}
            {active || paid || b.pending
              ? "Este cambio de acceso no modifica tus pagos. Puedes consultar tu suscripción a continuación."
              : "Este acceso no genera ningún cobro."}
          </p>
          <Action size="small" href={plus ? "/practicar" : "/gramatica?acceso=free"}>
            {plus ? "Ir a práctica" : pricing.freeButton}
          </Action>
        </div>
      )}
      {(!managed || active || paid) && (
        <p>
          {price} al mes. {b.ending ? "La renovación está cancelada." : pricing.plusDetails}
        </p>
      )}
      {paid && (
        <p className="rounded-xl bg-tint p-4 font-semibold">
          {b.ending && !managed ? "Acceso hasta el " : "Periodo pagado hasta el "}
          {fmt(b.paidThrough, user.zone)}
        </p>
      )}
      {b.status === "past_due" && (
        <p role="alert" className="text-error">
          La renovación ha fallado. Actualiza tu método de pago.
        </p>
      )}
      {b.pending ? (
        <>
          <Pending />
          <Form path="billing/abandon" label="Cerrar intento de pago" variant="outline" />
        </>
      ) : active ? (
        <>
          <Form
            path="billing/portal"
            label={b.ending ? "Reactivar y ver facturas" : "Ver facturas y método de pago"}
          />
          {!b.ending && (
            <Form
              path="billing/portal"
              label="Cancelar suscripción"
              data={{ cancel: true }}
              variant="outline"
            />
          )}
          <Form path="billing/status" label="Actualizar estado" reload variant="outline" />
        </>
      ) : (
        !managed &&
        !plus &&
        (!billingReady() ? (
          <div className="grid justify-items-start gap-4">
            <p className="text-muted">
              Las altas de Plus aún no están disponibles. Puedes seguir practicando todo el
              contenido gratuito.
            </p>
            <Action href="/gramatica?acceso=free">{pricing.freeButton}</Action>
          </div>
        ) : user.verifiedAt ? (
          <Form
            path="billing/checkout"
            label={"Desbloquear todo por " + price + "/mes"}
            variant="gold"
          />
        ) : (
          <Form path="auth/resend" label="Verificar correo">
            <p>Verifica tu correo antes de contratar Plus.</p>
          </Form>
        ))
      )}
    </div>
  );
}
