import { euros } from "@/lib/billing/money";
import { termSavings } from "@/lib/billing/terms";

export default function PlanSavings({ price, pricing, plan, term, dark = false }) {
  const comparison = termSavings(price, plan, term);
  if (!comparison || !pricing.equivalentLabel) return null;

  const { equivalent, saved, percentage } = comparison;
  const annual = term === "annual";
  const annualStyle = dark ? "bg-emerald-200 text-emerald-950" : "bg-emerald-800 text-white";
  const regularStyle = dark ? "bg-emerald-300/15 text-emerald-200" : "bg-success/10 text-success";
  const percent = percentage.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %";
  return (
    <span className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm tabular-nums">
      {saved > 0 && percentage > 0 && (
        <span
          className={
            "rounded-md px-2 py-1 font-bold " +
            (annual ? "text-sm " + annualStyle : "text-xs " + regularStyle)
          }
        >
          {pricing.savingsLabel.replace("{amount}", euros(saved)).replace("{percent}", percent)}
        </span>
      )}
      <span className={annual ? "font-bold" : dark ? "text-cloud" : "text-muted"}>
        {pricing.equivalentLabel.replace("{amount}", euros(equivalent))}
      </span>
    </span>
  );
}
