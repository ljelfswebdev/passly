import { endpoint } from "@/lib/api";
import { classSession } from "@/lib/classroom/session";
import { answerWork } from "@/lib/classroom/work";

export const PATCH = endpoint(
  async ({ params, body }) => answerWork(await classSession(params.code), params.work, body),
  { group: "class-answers", limit: 4000, anonymous: true },
);
