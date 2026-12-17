import { isTeacher, teacherAccount, hasSubscription, tierOverride } from "@/lib/billing/access";
import { euros } from "@/lib/billing/money";
import { Action, Label, Tag } from "../ui/Shared";
import { Form } from "../account/Forms";
import Icon from "../ui/Icon";

export default function TeacherPlan({ data, user, entry = false }) {
  const { classroom: c, pricing } = data.settings;
  if (!c) return null;
  const teacher = isTeacher(user);
  return (
    <div className="teacher-banner grid min-w-0 gap-7 rounded-panel bg-navy p-6 text-white sm:p-9 lg:grid-cols-[1.5fr_1fr] lg:items-center">
      <div className="grid justify-items-start gap-4">
        <Label light>{c.teacherPlan}</Label>
        <h2 className="h2">{c.teacherHeading}</h2>
        <p className="max-w-xl text-cloud">{c.teacherIntro}</p>
        <Action href="/clase" icon="user" variant="light" size="small">
          {c.studentCta}
        </Action>
      </div>
      <div className="grid min-w-0 justify-items-start gap-4 rounded-xl border border-white/20 bg-white/10 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <strong className="h3">{euros(data.price.teacher)}</strong>
          <span>{c.monthly}</span>
          {!data.salesOpen && !teacher && <Tag tone="grey">{pricing.comingSoon}</Tag>}
        </div>
        <p>{c.teacherBenefits}</p>
        {teacher ? (
          <Action href="/profesores" variant="gold">
            {c.dashboard}
          </Action>
        ) : !entry ? (
          <Action href="/profesores" variant="gold">
            {c.teacherCta}
          </Action>
        ) : !user ? (
          <div className="flex flex-wrap gap-3">
            <Action href="/login?next=/profesores" variant="gold">
              {c.teacherSignIn}
            </Action>
            <Action href="/registro?next=/profesores" variant="white">
              {c.teacherRegister}
            </Action>
          </div>
        ) : !teacherAccount(user) ||
          hasSubscription(user) ||
          user.billing?.pending ||
          tierOverride(user) !== "auto" ? (
          <Action href="/mi-cuenta/suscripcion?plan=teacher" variant="white">
            {pricing.label}
          </Action>
        ) : (
          data.salesOpen &&
          (user.verifiedAt ? (
            <Form
              path="billing/checkout"
              variant="gold"
              label={c.monthButton + " · " + euros(data.price.teacher)}
              data={{ plan: "teacher", amount: data.price.teacher, version: data.price.version }}
            />
          ) : (
            <Form path="auth/resend" label="Verificar correo" variant="gold" />
          ))
        )}
      </div>
    </div>
  );
}

export function TeacherSection({ data, user }) {
  return (
    <div className="grid gap-4">
      <TeacherPlan data={data} user={user} />
      <div className="flex flex-wrap items-center gap-2 text-muted">
        <Icon name="cap" />
        <span>{data.settings.classroom.studentHelp}</span>
      </div>
    </div>
  );
}
