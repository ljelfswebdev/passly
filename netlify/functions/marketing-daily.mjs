import { scheduledRequest } from "../../src/lib/scheduled-request.js";

export default async function marketingDaily() {
  await scheduledRequest("/api/marketing/daily");
}
