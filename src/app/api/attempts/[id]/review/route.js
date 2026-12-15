import { endpoint } from "@/lib/api";
import { owned } from "@/lib/learning/attempts";
import { openTask } from "@/lib/learning/assessment";
import { permitted } from "@/lib/billing/access";
import { RequestError } from "@/lib/request-error";
import { update } from "@/lib/db";
export const POST = endpoint(async ({ params, owner, user, body }) => {
  const attempt = await owned(params.id, owner, user);
  const q = attempt.questions.find((item) => item.id === body.id);
  if (
    !attempt.submitted ||
    !permitted(attempt, user) ||
    !q ||
    !openTask(q) ||
    !Array.isArray(body.checks) ||
    body.checks.length !== q.checklist.length ||
    body.checks.some((v) => typeof v !== "boolean")
  )
    throw new RequestError("Revisa los criterios de la tarea.");
  const a = await update("attempts", attempt._id, (current) => {
    if (current.owner !== owner) throw new RequestError("Acceso restringido.", 403);
    return { ...current, selfReview: { ...current.selfReview, [q.id]: body.checks } };
  });
  return { checks: a.selfReview[q.id] };
});
