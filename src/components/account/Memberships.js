"use client";

import { useState } from "react";
import { annualIsBestValue, planAmount, termLabel, terms } from "@/lib/billing/terms";
import { euros } from "@/lib/billing/money";
import { Form } from "./Forms";
import Checkout from "./Checkout";
import Icon from "../ui/Icon";
import BestValueBadge from "../BestValueBadge";
import PlanSavings from "../PlanSavings";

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
  currentTerm = "monthly",
}) {
  const options = [
    { plan: "juniors", title: copy.plan, details: copy.details },
    {
      plan: "plus",
      title: pricing.plusTitle,
      details: copy.standard,
    },
    {
      plan: "teacher",
      title: classroom.teacherPlan,
      details: classroom.teacherBenefits,
    },
  ];
  const [choice, select] = useState(initial);
  const selected = options.find((item) => item.plan === choice) || options[0];
  const [period, setPeriod] = useState(pricing.termLabel ? "annual" : "monthly");
  const term = changing ? currentTerm : period;
  const { plan } = selected;
  const amount = planAmount(price, plan, term);
  const highlightAnnual = pricing.bestValue && annualIsBestValue(price, plan);
  const { version } = price;
  const quote = { plan, term, amount, version };
  return (
    <div className="panel grid gap-5">
      {!changing && pricing.termLabel && (
        <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <legend className="mb-3 font-bold">{pricing.termLabel}</legend>
          {terms.map((value) => (
            <label
              key={value}
              className={
                "flex cursor-pointer flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-line p-3 text-sm font-bold has-checked:border-secondary has-checked:bg-tint has-focus-visible:outline " +
                (value === "annual" ? "col-span-full sm:col-span-1" : "")
              }
            >
              <input
                name="term"
                type="radio"
                checked={term === value}
                value={value}
                onChange={() => setPeriod(value)}
              />
              {termLabel(pricing, value)}
              {value === "annual" && highlightAnnual && (
                <BestValueBadge label={pricing.bestValue} />
              )}
            </label>
          ))}
        </fieldset>
      )}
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
              {euros(planAmount(price, option.plan, term))}{" "}
              <small className="text-sm">· {termLabel(pricing, term)}</small>
            </strong>
            <PlanSavings price={price} pricing={pricing} plan={option.plan} term={term} />
            {active === option.plan && (
              <span className="flex items-center gap-1 text-sm font-bold text-success">
                <Icon name="check" size={16} />
                {copy.current}
              </span>
            )}
          </label>
        ))}
      </fieldset>
      {term !== "monthly" && pricing.savingsBasis && (
        <p className="text-sm text-muted">{pricing.savingsBasis}</p>
      )}
      <p>{selected.details}</p>
      {!enabled ? (
        <p className="font-bold">{pricing.comingSoon}</p>
      ) : active === plan ? null : !verified ? (
        <Form path="auth/resend" label="Verificar correo" />
      ) : (
        <>
          <p className="text-sm text-muted">{pricing.plusDetails}</p>
          {plan === "plus" && !changing && term === "monthly" ? (
            <Checkout key={version} initial={quote} copy={pricing} />
          ) : (
            <Form
              key={plan + term + version}
              path={changing ? "billing/change" : "billing/checkout"}
              data={quote}
              label={
                (changing ? copy.change : pricing.checkoutButton) +
                " · " +
                euros(amount) +
                " · " +
                termLabel(pricing, term)
              }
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
