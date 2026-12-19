import { after } from "next/server";
import { endpoint } from "@/lib/api";
import { authenticate } from "@/lib/auth";

export const POST = endpoint(
  ({ body, params, user }) => authenticate(params.action, body, user, after),
  { group: "auth", limit: 90, size: 5000 },
);
