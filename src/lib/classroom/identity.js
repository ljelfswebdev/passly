import { store, update } from "../db.js";
import { RequestError } from "../request-error.js";

export function shortName(name) {
  const [first, second] = name.normalize("NFC").trim().split(/\s+/);
  return first + (second ? " " + Array.from(second)[0].toLocaleUpperCase("es") + "." : "");
}

export function studentName(value) {
  if (
    typeof value !== "string" ||
    !/^[\p{L}][\p{L}'’-]{0,35}(?: +\p{L}\.?)?$/u.test(value.normalize("NFC").trim())
  )
    throw new RequestError("Escribe solo el nombre y, si quieres, la inicial del apellido.", 422);
  return shortName(value);
}

export function memberships(userId) {
  return store().list("classes", { "students.account": userId }, "created", 0);
}

export async function assertNoClassRecords(id) {
  const rooms = await store().list("classes", { teacher: id }, "created", 0);
  if (rooms.some((room) => room.students.length)) {
    throw new RequestError(
      "Hay participantes en tus clases. Antes de eliminar la cuenta, coordina la entrega de los registros y la baja del alumnado con el responsable.",
      409,
    );
  }
}

export async function cleanMemberships(userId) {
  const db = store();
  for (const room of await memberships(userId)) {
    const student = room.students.find((s) => s.account === userId);
    if (!student) continue;
    await update("classes", room._id, (current) => ({
      ...current,
      students: current.students.filter((s) => s.account !== userId),
    }));
    await db.remove("classWork", { room: room._id, student: student.id });
  }
  for (const room of await db.list("classes", { teacher: userId }, "created", 0)) {
    await db.remove("classWork", { room: room._id });
    await db.remove("assignments", { room: room._id });
    await db.remove("classes", { _id: room._id });
  }
}
