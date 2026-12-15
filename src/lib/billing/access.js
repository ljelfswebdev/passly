export const fee = 299;
export const teacherFee = 899;
export function hasPaidPlus(user, now = Date.now()) {
  const b = user?.billing;
  return Boolean(
    b?.paidThrough > now &&
    b?.verified &&
    b.price === (b.agreement?.price ?? process.env.STRIPE_PRICE_ID) &&
    b.product === process.env.STRIPE_PRODUCT_ID &&
    b.product &&
    b.price &&
    b.live === !!process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_"),
  );
}
// Only the access checks use the override. Stripe always owns billing state.
export function tierOverride(user) {
  return user?.role === "student" &&
    user.active &&
    ["free", "plus", "teacher"].includes(user.tierOverride)
    ? user.tierOverride
    : "auto";
}
export function hasPlus(user, now = Date.now()) {
  const tier = tierOverride(user);
  return tier === "auto" ? hasPaidPlus(user, now) : tier === "plus" || tier === "teacher";
}

export function isTeacher(user, now = Date.now()) {
  if (!user?.active || user.role !== "student") return false;
  const tier = tierOverride(user);
  return (
    tier === "teacher" ||
    (tier === "auto" &&
      hasPaidPlus(user, now) &&
      user.billing.agreement?.plan === "teacher" &&
      user.billing.agreement.amount === teacherFee)
  );
}

export function teacherAccount(user) {
  return isTeacher(user) || (user?.accountType === "teacher" && tierOverride(user) === "auto");
}
export function hasSubscription(user) {
  const b = user?.billing;
  return !!b?.subscription && !["canceled", "incomplete_expired"].includes(b.status);
}
export function hasBillingActivity(user, now = Date.now()) {
  return (
    hasPaidPlus(user, now) ||
    hasSubscription(user) ||
    !!user?.billing?.pending ||
    user?.billing?.lock > now
  );
}
// Editorial access belongs to the CMS. The learner site and its API always
// check the same subscription or manual grant, including during development.
export function permitted(item, user) {
  return item?.access === "free" || (item?.access === "plus" && hasPlus(user));
}
export function paidThrough(invoice, subscription, config = process.env, agreement = null) {
  const amount = agreement?.amount ?? fee;
  const priceId = agreement?.price ?? config.STRIPE_PRICE_ID;
  const item = subscription?.items?.data?.[0];
  if (
    !item ||
    subscription.items.data.length !== 1 ||
    invoice.status !== "paid" ||
    invoice.currency !== "eur" ||
    !Number.isSafeInteger(amount) ||
    amount < 50 ||
    invoice.amount_paid !== amount ||
    invoice.customer !== subscription.customer ||
    invoice.parent?.subscription_details?.subscription !== subscription.id ||
    invoice.livemode !== subscription.livemode ||
    invoice.livemode !== config.STRIPE_SECRET_KEY?.startsWith("sk_live_")
  )
    return 0;
  const p = item.price;
  if (
    !config.STRIPE_PRODUCT_ID ||
    !priceId ||
    p.id !== priceId ||
    p.product !== config.STRIPE_PRODUCT_ID ||
    p.currency !== "eur" ||
    p.unit_amount !== amount ||
    p.recurring?.interval !== "month" ||
    p.recurring.interval_count !== 1 ||
    item.quantity !== 1
  )
    return 0;
  const line = invoice.lines?.data?.find(
    (l) =>
      l.parent?.subscription_item_details?.subscription_item === item.id &&
      !l.parent.subscription_item_details.proration &&
      l.pricing?.price_details?.price === p.id &&
      l.amount === amount,
  );
  return line?.period?.end ? 1000 * line.period.end : 0;
}
