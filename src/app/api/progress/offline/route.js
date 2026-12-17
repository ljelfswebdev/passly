import { endpoint } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { importWorksheet } from "@/lib/learning/attempts";

export const POST = endpoint(({ body, user }) => importWorksheet(requireUser(user), body), {
  group: "offline",
  limit: 20,
  size: 4096,
});
