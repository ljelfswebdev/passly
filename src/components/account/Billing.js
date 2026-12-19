import Checkout from "./Checkout";
import { termLabel } from "@/lib/billing/terms";
import { euros } from "@/lib/billing/money";
import { fmt } from "@/lib/learning/constants";
import {
  legacyFee,
  planName,
  membership,
  isTeacher,
  hasPlus,
  hasPaidPlus,
  hasSubscription,
  tierOverride,
} from "@/lib/billing/access";
import { Form, Pending } from "./Forms";
import { Action, Tag } from "../ui/Shared";
export default function Billing({ user, pricing, salesOpen, price, copy }) {
  const teacher = isTeacher(user),
    plus = hasPlus(user),
    b = user.billing || {},
    active = hasSubscription(user),
    paid = hasPaidPlus(user),
    tier = tierOverride(user),
    managed = tier !== "auto";
  if (copy && !managed && !active && !paid && !b.pending) return null;

  if (!salesOpen && !managed && !active && !paid && !b.pending)
    return (
      <div className="panel grid justify-items-start gap-4">
        <Tag tone="green">{pricing.freeTitle}</Tag>
        <h2 className="h3">
          {pricing.plusTitle} · {pricing.comingSoon}
        </h2>
        <p>{pricing.intro}</p>
        <Action href="/gramatica?acceso=free">{pricing.freeButton}</Action>
      </div>
    );
  return (
    <div className="panel grid gap-5">
      <Tag tone={plus ? "gold" : "blue"}>{planName(membership(user)) || "Gratis"}</Tag>
      <h2 className="h3">
        {plus ? planName(membership(user)) : managed ? pricing.freeTitle : "Tu suscripción"}
      </h2>
      {managed && (
        <div className="grid justify-items-start gap-3 rounded-xl bg-tint p-4">
          <strong>
            {teacher
              ? "Teacher"
              : membership(user) === "juniors"
                ? copy?.plan || "Juniors"
                : plus
                  ? "Acceso Plus de cortesía"
                  : "Acceso gratuito asignado"}
          </strong>
          <p>
            {plus
              ? membership(user) === "juniors"
                ? copy?.details || pricing.intro
                : teacher
                  ? ""
                  : copy?.standard || pricing.intro
              : "El equipo de Passly ha limitado tu cuenta al contenido gratuito."}{" "}
            {active || paid || b.pending
              ? "Este cambio de acceso no modifica tus pagos. Puedes consultar tu suscripción a continuación."
              : "Este acceso no genera ningún cobro."}
          </p>
          <Action
            size="small"
            href={
              membership(user) === "juniors"
                ? "/juniors"
                : plus
                  ? "/practicar"
                  : "/gramatica?acceso=free"
            }
          >
            {plus ? "Ir a práctica" : pricing.freeButton}
          </Action>
        </div>
      )}
      {(active || paid || b.pending) && (
        <p>
          {euros(
            b.pendingPlan?.amount ?? b.agreement?.amount ?? (teacher ? price.teacher : legacyFee),
          )}{" "}
          · {termLabel(pricing, b.pendingPlan?.term ?? b.agreement?.term)}.{" "}
          {b.ending ? "La renovación está cancelada." : !teacher && pricing.plusDetails}
        </p>
      )}
      {copy && b.nextPlan && !b.ending && (
        <p className="font-bold">
          {copy.scheduled} · {planName(b.nextPlan.plan)} · {euros(b.nextPlan.amount)} ·{" "}
          {termLabel(pricing, b.nextPlan.term)} · {fmt(b.paidThrough, user.zone)}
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
        !teacher &&
        !managed &&
        !plus &&
        salesOpen &&
        (user.verifiedAt ? (
          <>
            <p>{pricing.plusDetails}</p>
            <Checkout
              key={price.version}
              initial={{ amount: price.amount, version: price.version }}
              copy={pricing}
            />
          </>
        ) : (
          <Form path="auth/resend" label="Verificar correo">
            <p>Verifica tu correo antes de contratar Plus.</p>
          </Form>
        ))
      )}
    </div>
  );
}
