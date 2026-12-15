import { endpoint } from "@/lib/api";
import { owned, saveAnswer, submit } from "@/lib/learning/attempts";
import { project } from "@/lib/learning/assessment";
export const PATCH = endpoint(
  ({ body, user, owner, params }) => saveAnswer(params.id, owner, user, body),
  { group: "answers", limit: 300, size: 32000 },
);
export const GET = endpoint(async ({ user, owner, params }) => {
  const a = await owned(params.id, owner, user);
  return project(
    a.deadline && a.deadline <= Date.now() && !a.submitted
      ? await submit(params.id, owner, user)
      : a,
  );
});
