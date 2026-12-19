export const plans = ["juniors", "plus", "teacher"];
export const terms = ["monthly", "quarterly", "annual"];

export function recurringFor(term = "monthly") {
  switch (term) {
    case "monthly":
      return { interval: "month", interval_count: 1 };
    case "quarterly":
      return { interval: "month", interval_count: 3 };
    case "annual":
      return { interval: "year", interval_count: 1 };
    default:
      return null;
  }
}

export function matchesTerm(price, term) {
  const expected = recurringFor(term);
  return Boolean(
    expected &&
    price.recurring?.interval === expected.interval &&
    price.recurring.interval_count === expected.interval_count,
  );
}

export function planAmount(list, plan, term = "monthly") {
  if (term === "monthly") return plan === "plus" ? list.amount : list[plan];
  return list[term][plan];
}

export function termLabel(pricing, term = "monthly") {
  return pricing[term + "Term"] || "/ mes";
}

// Compare full-period prices in cents before rounding either display value.
export function termSavings(list, plan, term) {
  const recurring = recurringFor(term);
  if (!recurring || (recurring.interval === "month" && recurring.interval_count === 1)) return null;
  const months = recurring.interval_count * (recurring.interval === "year" ? 12 : 1);
  const total = planAmount(list, plan, term);
  const baseline = planAmount(list, plan) * months;
  const saved = Math.max(0, baseline - total);
  return {
    equivalent: Math.round(total / months),
    saved,
    percentage: saved ? Math.round((saved * 1000) / baseline) / 10 : 0,
  };
}

// Compare a full year in cents so rounding the monthly equivalent cannot create a tie.
export function annualIsBestValue(price, plan) {
  const annual = planAmount(price, plan, "annual");
  return annual < planAmount(price, plan) * 12 && annual < planAmount(price, plan, "quarterly") * 4;
}
