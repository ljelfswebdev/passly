import { endpoint } from "@/lib/api";
import { classSession } from "@/lib/classroom/session";
import { answerWork } from "@/lib/classroom/work";

export const POST = endpoint(
  async ({ params, body }) => answerWork(await classSession(params.code), params.work, body, true),
  { group: "class-submit", limit: 300, anonymous: true },
);
