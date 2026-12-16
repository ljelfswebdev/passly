import { requireTrial, trialAllowed, trialCookie } from "../trial.js";
import { cookies } from "next/headers.js";
import { member, roomByCode, studentToken } from "./rooms.js";
import { RequestError } from "../request-error.js";
import { siteUrl, session } from "../auth.js";

const name = (room) => "passly_class_" + room._id;

export async function setDevice(room, student) {
  const jar = await cookies();
  if (!student) {
    for (const item of jar.getAll()) {
      if (item.name.startsWith("passly_class_")) jar.delete(item.name);
    }
    jar.delete(trialCookie);
  } else
    jar.set(name(room), studentToken(room, student.id), {
      httpOnly: true,
      secure: siteUrl().startsWith("https:"),
      sameSite: "lax",
      path: "/",
    });
}

export async function classSession(code, optional = false) {
  if (optional && !(await trialAllowed())) return { room: null, student: null, account: null };
  if (!optional) await requireTrial();
  const [room, { user }] = await Promise.all([roomByCode(code), session()]);
  const account = user?.role === "student" ? user : null;
  const student =
    room &&
    (account
      ? room.students.find((s) => s.account === account._id)
      : member(room, (await cookies()).get(name(room))?.value));
  if (!optional && !student) throw new RequestError("Vuelve a entrar en tu clase.", 403);
  return { room, student, account };
}
