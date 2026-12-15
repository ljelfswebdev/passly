import Checkout from "./Checkout";
import { euros } from "@/lib/billing/money";
import { fmt } from "@/lib/learning/constants";
import {
  fee,
  teacherFee,
  teacherAccount,
  hasPlus,
  hasPaidPlus,
  hasSubscription,
  tierOverride,
} from "@/lib/billing/access";
import { Form, Pending } from "./Forms";
import { Action, Tag } from "../ui/Shared";
export default function Billing({ user, pricing, salesOpen, price }) {
  const teacher = teacherAccount(user),
    plus = hasPlus(user),
    b = user.billing || {},
    active = hasSubscription(user),
    paid = hasPaidPlus(user),
    tier = tierOverride(user),
    managed = tier !== "auto";
  // TeacherPlan handles new subscriptions. Keep existing invoice and renewal controls here.
  if (teacher && !active && !paid && !b.pending) return null;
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
      <Tag tone={plus ? "gold" : "blue"}>
        {teacher ? pricing.plusTitle : plus ? "Plus" : "Gratis"}
      </Tag>
      <h2 className="h3">
        {teacher
          ? "Tu suscripción"
          : plus
            ? pricing.plusTitle
            : managed
              ? pricing.freeTitle
              : "Tu suscripción"}
      </h2>
      {managed && (
        <div className="grid justify-items-start gap-3 rounded-xl bg-tint p-4">
          <strong>
            {teacher
              ? pricing.plusTitle
              : plus
                ? "Acceso Plus de cortesía"
                : "Acceso gratuito asignado"}
          </strong>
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
      {(active || paid || b.pending) && (
        <p>
          {euros(b.pendingPlan?.amount ?? b.agreement?.amount ?? (teacher ? teacherFee : fee))} al
          mes. {b.ending ? "La renovación está cancelada." : !teacher && pricing.plusDetails}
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
            <Checkout initial={price} copy={pricing} />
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
