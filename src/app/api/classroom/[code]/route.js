import { requireTrial } from "@/lib/trial";
import { endpoint } from "@/lib/api";
import { RequestError } from "@/lib/request-error";
import { joinRoom } from "@/lib/classroom/rooms";
import { classSession, setDevice } from "@/lib/classroom/session";
import { startWork } from "@/lib/classroom/work";

export const POST = endpoint(
  async ({ params: { code }, body, user }) => {
    if (body.action === "join") {
      await requireTrial();
      const { room, student, pin } = await joinRoom(code, body.name, body.pin, user);
      if (!student.account) await setDevice(room, student);
      return { pin };
    }
    const session = await classSession(code);
    if (body.action === "leave") {
      await setDevice(session.room, null);
      return { ok: true };
    }
    if (body.action === "start") return startWork(session, body);
    throw new RequestError("Acción no válida.");
  },
  { group: "class-entry", limit: 180 },
);
