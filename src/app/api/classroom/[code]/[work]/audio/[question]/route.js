import { endpoint } from "@/lib/api";
import { classSession } from "@/lib/classroom/session";
import { studentWork } from "@/lib/classroom/work";
import { closed } from "@/lib/classroom/assignments";
import { RequestError } from "@/lib/request-error";
import { recordingData } from "@/lib/learning/recording";
import { audioResponse } from "@/lib/learning/audio-response";

export const GET = endpoint(
  async ({ params, request }) => {
    const { work, assignment } = await studentWork(await classSession(params.code), params.work);
    if (closed(assignment)) throw new RequestError("Esta tarea está cerrada.", 403);
    return audioResponse(await recordingData(work, params.question), request);
  },
  { anonymous: true },
);
