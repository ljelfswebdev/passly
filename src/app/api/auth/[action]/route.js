import { endpoint } from "@/lib/api";
import { authenticate } from "@/lib/auth";
export const POST = endpoint(({ body, params, user }) => authenticate(params.action, body, user), {
  group: "auth",
  limit: 15,
  size: 5000,
});
