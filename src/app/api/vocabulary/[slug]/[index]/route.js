import { endpoint } from "@/lib/api";
import { readPublished, revision } from "@/lib/admin/catalogue";
import { permitted } from "@/lib/billing/access";
import { audioResponse } from "@/lib/learning/audio-response";
import { RequestError } from "@/lib/request-error";

export const GET = endpoint(async ({ params, user, request }) => {
  const { papers } = await readPublished();
  const paper = papers.find((p) => p.slug === params.slug && p.training === "dictation");
  if (!paper || !permitted(paper, user) || !/^\d{1,3}$/.test(params.index))
    throw new RequestError("Audio no disponible.", 404);
  const q = (await revision(paper.hash)).questions[Number(params.index)];
  if (!q?.audio) throw new RequestError("Audio no disponible.", 404);
  return audioResponse(Buffer.from(q.audio, "base64"), request);
});
