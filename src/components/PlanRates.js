import { euros } from "@/lib/billing/money";
import { annualIsBestValue, planAmount, termLabel, terms } from "@/lib/billing/terms";
import BestValueBadge from "./BestValueBadge";
import PlanSavings from "./PlanSavings";

export default function PlanRates({ data, plan, dark = false }) {
  const { pricing } = data.settings;
  if (!pricing.termLabel) {
    return (
      <p>
        <strong className="h3">{euros(planAmount(data.price, plan))}</strong> / mes
      </p>
    );
  }
  const highlight = pricing.bestValue && annualIsBestValue(data.price, plan);
  const featuredStyle = dark
    ? "bg-amber-300/10 ring-amber-300/70"
    : "bg-amber-300/15 ring-amber-500/70";

  return (
    <dl
      aria-label={pricing.termLabel}
      className={"w-full rounded-xl tabular-nums " + (dark ? "bg-white/10" : "bg-surface")}
    >
      {terms.map((term) => {
        const featured = term === "annual" && highlight;
        return (
          <div
            key={term}
            className={
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 sm:px-4 " +
              (featured
                ? "rounded-xl ring-1 ring-inset " + featuredStyle
                : dark
                  ? "border-white/15 not-first:border-t"
                  : "border-line not-first:border-t")
            }
          >
            <dt className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
              {termLabel(pricing, term)}
              {featured && <BestValueBadge label={pricing.bestValue} />}
              {term !== "monthly" && pricing.savingsBasis && (
                <span className="sr-only"> · {pricing.savingsBasis}</span>
              )}
            </dt>
            <dd className="text-right text-lg font-bold">
              {euros(planAmount(data.price, plan, term))}
            </dd>
            {term !== "monthly" && pricing.equivalentLabel && (
              <dd className="col-span-full">
                <PlanSavings
                  price={data.price}
                  pricing={pricing}
                  plan={plan}
                  term={term}
                  dark={dark}
                />
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
