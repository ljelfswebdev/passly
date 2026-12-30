import { scheduledRequest } from "../../src/lib/scheduled-request.js";

export default async function billingReconcile() {
  await scheduledRequest("/api/billing/reconcile");
}
