"use client";

import { useState } from "react";
import { euros } from "@/lib/billing/money";
import { Form } from "./Forms";
import Checkout from "./Checkout";
import Icon from "../ui/Icon";

export default function Memberships({
  initial,
  active,
  enabled,
  verified,
  price,
  pricing,
  copy,
  classroom,
  eligibility,
  changing,
}) {
  const options = [
    { plan: "juniors", title: copy.plan, details: copy.details, amount: price.juniors },
    {
      plan: "plus",
      title: pricing.plusTitle,
      details: copy.standard,
      amount: price.amount,
    },
    {
      plan: "teacher",
      title: classroom.teacherPlan,
      details: classroom.teacherBenefits,
      amount: price.teacher,
    },
  ];
  const [choice, select] = useState(initial);
  const selected = options.find((item) => item.plan === choice) || options[0];
  const { plan, amount } = selected;
  const { version } = price;
  const quote = { plan, amount, version };
  return (
    <div className="panel grid gap-5">
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="h4 mb-4">{copy.select}</legend>
        {options.map((option) => (
          <label
            key={option.plan}
            className="grid cursor-pointer content-start gap-3 rounded-panel border-2 border-line p-4 has-checked:border-secondary has-checked:bg-tint has-focus-visible:outline"
          >
            <span className="flex items-center gap-2 font-bold">
              <input
                type="radio"
                name="membership"
                value={option.plan}
                checked={option.plan === plan}
                onChange={() => select(option.plan)}
              />
              {option.title}
            </span>
            <strong className="h4">
              {euros(option.amount)} <small className="text-sm">{classroom.monthly}</small>
            </strong>
            {active === option.plan && (
              <span className="flex items-center gap-1 text-sm font-bold text-success">
                <Icon name="check" size={16} />
                {copy.current}
              </span>
            )}
          </label>
        ))}
      </fieldset>
      <p>{selected.details}</p>
      {!enabled ? (
        <p className="font-bold">{pricing.comingSoon}</p>
      ) : active === plan ? null : !verified ? (
        <Form path="auth/resend" label="Verificar correo" />
      ) : (
        <>
          <p className="text-sm text-muted">{pricing.plusDetails}</p>
          {plan === "plus" && !changing ? (
            <Checkout key={version} initial={quote} copy={pricing} />
          ) : (
            <Form
              key={plan}
              path={changing ? "billing/change" : "billing/checkout"}
              data={quote}
              label={(changing ? copy.change : pricing.checkoutButton) + " · " + euros(amount)}
            >
              {plan === "teacher" && (
                <label className="flex items-start gap-3">
                  <input type="checkbox" required value="yes" name="eligible" />
                  {eligibility}
                </label>
              )}
              {changing && (
                <label className="flex items-start gap-3">
                  <input type="checkbox" required value="yes" name="confirm" />
                  {copy.confirm}
                </label>
              )}
            </Form>
          )}
        </>
      )}
    </div>
  );
}
