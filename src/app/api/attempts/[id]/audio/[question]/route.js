import { audioResponse } from "@/lib/learning/audio-response";
import { endpoint } from "@/lib/api";
import { recordingFor } from "@/lib/learning/recording";

export const GET = endpoint(async ({ owner, user, params, request }) => {
  const data = await recordingFor(params.id, params.question, owner, user);
  return audioResponse(data, request);
});
