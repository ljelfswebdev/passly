import { endpoint } from "@/lib/api";
import { owned } from "@/lib/learning/attempts";
import { store } from "@/lib/db";
import { RequestError } from "@/lib/request-error";
export const POST = endpoint(async ({ params, user, owner, body }) => {
  const a = await owned(params.id, owner, user);
  const q = a.questions.find((q) => q.id === body.id);
  if (!q) throw new RequestError("Pregunta desconocida.");
  await store().save("reports", {
    _id: a._id + "-" + q.id,
    question: q.id,
    prompt: q.prompt,
    ...(body.translation === true && q.type === "translation" && (a.submitted || a.checked[q.id])
      ? { translation: a.answers[q.id] }
      : {}),
    revision: a.revision,
    created: Date.now(),
    owner,
    status: "pending",
  });
  return { message: "Aviso enviado al equipo." };
});
