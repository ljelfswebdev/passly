import { endpoint, json } from "@/lib/api";
import { classSession } from "@/lib/classroom/session";
import { personalRecord } from "@/lib/classroom/personal";

export const GET = endpoint(
  async ({ params }) => {
    const { room, student } = await classSession(params.code);
    const record = await personalRecord(room, student);
    return json(record, 200, { "Content-Disposition": 'attachment; filename="passly-clase.json"' });
  },
  { group: "class-export" },
);
