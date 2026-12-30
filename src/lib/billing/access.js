import { matchesTerm } from "./terms.js";
import { isJunior } from "../learning/juniors.js";
export const fee = 599;
export const juniorFee = 399;
export const legacyFee = 299;
export const teacherFee = 1299;
export function hasPaidPlus(user, now = Date.now()) {
  const b = user?.billing;
  return Boolean(
    b?.paidThrough > now &&
    b?.verified &&
    b.price === (b.agreement?.price ?? process.env.STRIPE_PRICE_ID) &&
    b.product === (b.agreement?.product ?? process.env.STRIPE_PRODUCT_ID) &&
    b.product &&
    b.price &&
    typeof b.live === "boolean" &&
    process.env.STRIPE_SECRET_KEY?.startsWith(b.live ? "sk_live_" : "sk_test_"),
  );
}
// Only the access checks use the override. Stripe always owns billing state.
export function tierOverride(user) {
  return user?.role === "student" &&
    user.active &&
    ["free", "plus", "juniors", "teacher"].includes(user.tierOverride)
    ? user.tierOverride
    : "auto";
}
export function planName(plan) {
  return { teacher: "Teacher", juniors: "Juniors", plus: "Plus" }[plan];
}
export function membership(user, now = Date.now()) {
  const tier = tierOverride(user);
  if (tier !== "auto") return tier;
  if (!hasPaidPlus(user, now)) return "free";
  const agreement = user.billing.agreement;
  // Original student agreements did not store a plan code.
  const plan = agreement?.plan ?? "plus";
  if (
    plan === "teacher" &&
    Number.isSafeInteger(agreement.amount) &&
    agreement.amount >= 50 &&
    user.active &&
    user.role === "student"
  )
    return plan;
  if (plan === "juniors" && Number.isSafeInteger(agreement.amount) && agreement.amount >= 50)
    return plan;
  return plan === "plus" ? plan : "free";
}
export function hasPlus(user, now = Date.now()) {
  return membership(user, now) !== "free";
}
export function isTeacher(user, now = Date.now()) {
  return membership(user, now) === "teacher";
}

export function teacherAccount(user) {
  return (
    isTeacher(user) ||
    (user?.accountType === "teacher" && tierOverride(user) === "auto" && !hasPaidPlus(user))
  );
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
  if (item?.access === "free") return true;
  if (item?.access !== "plus") return false;
  const plan = membership(user);
  const routes = item.routes ?? [item.route];
  return (
    plan === "teacher" ||
    (routes.length > 0 && routes.every((route) => plan === (isJunior(route) ? "juniors" : "plus")))
  );
}
export function paidThrough(invoice, subscription, config = process.env, agreement = null) {
  const amount = agreement?.amount ?? legacyFee;
  const priceId = agreement?.price ?? config.STRIPE_PRICE_ID;
  const product = agreement?.product ?? config.STRIPE_PRODUCT_ID;
  const item = subscription?.items?.data?.[0];
  if (
    !item ||
    subscription.items.data.length !== 1 ||
    invoice.status !== "paid" ||
    invoice.paid_out_of_band ||
    invoice.amount_paid_off_stripe > 0 ||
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
    !product ||
    !priceId ||
    p.id !== priceId ||
    p.product !== product ||
    p.currency !== "eur" ||
    p.unit_amount !== amount ||
    !matchesTerm(p, agreement?.term) ||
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
