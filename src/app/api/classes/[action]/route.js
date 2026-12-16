import { recordingData } from "@/lib/learning/recording";
import { audioResponse } from "@/lib/learning/audio-response";
import { questionsFor } from "@/lib/classroom/assignments";
import { endpoint } from "@/lib/api";
import { RequestError } from "@/lib/request-error";
import { siteFields } from "@/lib/admin/site";
import { createRoom, manageRoom, teacherRoom, requireTeacher } from "@/lib/classroom/rooms";
import {
  assignments,
  assignmentIn,
  exerciseOptions,
  manageAssignment,
  publish,
  duplicateRoom,
} from "@/lib/classroom/assignments";
import { summaries, csvReport, grade } from "@/lib/classroom/work";

export const POST = endpoint(
  async ({ user, params, body }) => {
    requireTeacher(user);
    switch (params.action) {
      case "create":
        return { id: (await createRoom(user, body.name))._id };
      case "copy":
        return duplicateRoom(user, body);
      case "manage":
        return manageRoom(user, body);
      case "options":
        return exerciseOptions(user, body);
      case "publish":
        return publish(user, body);
      case "assignment":
        return manageAssignment(user, body);
      case "grade":
        return grade(user, body);
      default:
        throw new RequestError("Acción desconocida.", 404);
    }
  },
  { group: "classes", size: 64000, limit: 90 },
);

export const GET = endpoint(async ({ user, params, request }) => {
  if (params.action === "audio") {
    const query = new URL(request.url).searchParams;
    const room = await teacherRoom(user, query.get("room"));
    const row = await assignmentIn(room, query.get("assignment"));
    const task = row.tasks.find((t) => t.id === query.get("task"));
    if (task?.kind !== "paper") throw new RequestError("Audio no disponible.", 404);
    const { questions } = await questionsFor(task, await siteFields());
    const bytes = await recordingData(
      { mode: "paper", revision: task.hash, questions },
      query.get("question"),
    );
    return audioResponse(bytes, request);
  }
  if (params.action !== "export") throw new RequestError("Acción desconocida.", 404);
  const query = new URL(request.url).searchParams;
  const room = await teacherRoom(user, query.get("room"));
  const id = query.get("assignment");
  const tasks = id ? [await assignmentIn(room, id)] : await assignments(room);
  const works = await summaries(room, id ? { assignment: id } : {});
  const csv = csvReport(room, tasks, works, (await siteFields()).classroom);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Passly-registro.csv"',
      "Cache-Control": "private, no-store",
    },
  });
});
