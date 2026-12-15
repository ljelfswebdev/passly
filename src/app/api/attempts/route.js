import { endpoint } from "@/lib/api";
import { ensureOwner } from "@/lib/auth";
import { start } from "@/lib/learning/attempts";
export const POST = endpoint(async ({ body, user }) => start(body, await ensureOwner(), user), {
  group: "start",
  limit: 40,
});
