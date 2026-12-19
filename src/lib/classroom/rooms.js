import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { store, update } from "../db.js";
import { isTeacher } from "../billing/access.js";
import { studentName } from "./identity.js";
import { sign } from "../auth.js";
import { RequestError } from "../request-error.js";

export const digits = () => String(randomInt(10000000, 100000000));
export function requireTeacher(user) {
  if (!isTeacher(user)) throw new RequestError("Acceso restringido.", 403);
}

export function label(value, max = 80) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[<>\p{Cc}\p{Cf}]/u.test(value)
  )
    throw new RequestError("Revisa el nombre.", 422);
  return value.trim().normalize("NFC").replace(/\s+/gu, " ");
}

export function validId(value) {
  if (typeof value !== "string" || !/^[a-f0-9-]{36}$/.test(value))
    throw new RequestError("Registro no disponible.", 404);
  return value;
}

export async function teacherRoom(user, id) {
  requireTeacher(user);
  const room = await store().get("classes", validId(id));
  if (!room || room.teacher !== user._id) throw new RequestError("Clase no disponible.", 404);
  return room;
}

export function teacherRooms(user) {
  requireTeacher(user);
  return store().list("classes", { teacher: user._id }, "created", 0);
}

async function availableSlot(user) {
  const slots = new Set((await teacherRooms(user)).map((r) => r.activeSlot));
  for (let i = 0; i < 20; i++) {
    const slot = user._id + "-" + i;
    if (!slots.has(slot)) return slot;
  }
  throw new RequestError("Límite de 20 clases activas.", 409);
}

export async function unusedCode() {
  for (let i = 0; i < 6; i++) {
    const code = digits();
    if (!(await store().list("classes", { code }, "created", 1)).length) return code;
  }
  throw new RequestError("Vuelve a intentarlo.", 409);
}

export async function createRoom(user, name) {
  requireTeacher(user);
  const room = await store().save("classes", {
    _id: randomUUID(),
    teacher: user._id,
    name: label(name),
    code: await unusedCode(),
    created: Date.now(),
    archived: false,
    activeSlot: await availableSlot(user),
    students: [],
  });
  return room;
}

export async function manageRoom(user, input) {
  const room = await teacherRoom(user, input.room);
  switch (input.action) {
    case "lock":
    case "unlock":
      room.locked = input.action === "lock";
      break;
    case "revoke-all":
      room.deviceVersion = randomUUID();
      break;
    case "revoke": {
      const student = room.students.find((s) => !s.account && s.id === input.student);
      if (!student) throw new RequestError("Alumno no encontrado.", 404);
      student.deviceVersion = randomUUID();
      break;
    }
    case "archive":
      room.deviceVersion = randomUUID();
      delete room.activeSlot;
      room.archived = true;
      break;
    case "restore":
      if (!room.archived) throw new RequestError("La clase ya está activa.");
      room.activeSlot = await availableSlot(user);
      room.archived = false;
      break;
    case "rotate":
      room.code = await unusedCode();
      break;
    case "remove":
      if (!room.students.some((s) => s.id === input.student))
        throw new RequestError("Alumno no encontrado.", 404);
      room.students = room.students.filter((s) => s.id !== input.student);
      break;
    default:
      throw new RequestError("Acción no válida.");
  }
  await store().save("classes", room, room.v);
  if (input.action === "remove")
    await store().remove("classWork", { room: room._id, student: input.student });
  return { ok: true };
}

export async function roomByCode(code) {
  if (typeof code !== "string" || !/^\d{8}$/.test(code)) return null;
  const [room] = await store().list("classes", { code, archived: false }, "created", 1);
  if (!room || !isTeacher(await store().get("users", room.teacher))) return null;
  return room;
}

const pinKey = (room, id, pin) => sign(["class-pin", room._id, id, pin].join(":"));
export const deviceSeconds = 2 * 60 * 60;

export function studentToken(room, id, expires = Date.now() + deviceSeconds * 1000) {
  const student = room.students.find((s) => s.id === id);
  const signature = sign(
    [
      "class-device",
      room._id,
      room.code,
      room.deviceVersion,
      id,
      student?.deviceVersion,
      expires,
    ].join(":"),
  );
  return [id, expires, signature].join(".");
}

export function member(room, token) {
  if (!room || room.archived || !token) return undefined;
  const [id, expires] = token.split(".");
  if (!Number.isSafeInteger(Number(expires)) || Number(expires) <= Date.now()) return undefined;
  const expected = Buffer.from(studentToken(room, id, Number(expires)));
  const input = Buffer.from(token);
  if (input.length !== expected.length || !timingSafeEqual(input, expected)) return undefined;
  return room.students.find((student) => !student.account && student.id === id);
}

export async function leaveGuest(room, student) {
  if (student.account) return;
  await update("classes", room._id, (current) => {
    const guest = current.students.find((s) => !s.account && s.id === student.id);
    if (!guest || guest.deviceVersion !== student.deviceVersion) return null;
    guest.deviceVersion = randomUUID();
    return current;
  });
}

export async function joinRoom(code, name, pin, user = null) {
  const room = await roomByCode(code);
  if (!room) throw new RequestError("Clase no disponible.", 404);
  const display = studentName(name);
  const account = user?.active && user.role === "student" ? user._id : null;
  const linked = account && room.students.find((s) => s.account === account);
  if (linked) return { room, student: linked };
  const key = display.toLocaleLowerCase("es");
  if (!account && pin !== undefined) {
    const match = room.students.find((s) => !s.account && s.key === key);
    if (
      !match ||
      typeof pin !== "string" ||
      !/^\d{8}$/.test(pin) ||
      !timingSafeEqual(Buffer.from(match.pinHash), Buffer.from(pinKey(room, match.id, pin)))
    )
      throw new RequestError("Comprueba el nombre y el PIN.", 403);
    return { room, student: match };
  }
  const id = randomUUID();
  const secret = digits();
  const student = {
    id,
    name: display,
    key,
    ...(account ? { account } : { pinHash: pinKey(room, id, secret) }),
    joined: Date.now(),
  };
  const joined = await update(
    "classes",
    room._id,
    (current) => {
      if (current.archived || current.locked || current.code !== code)
        throw new RequestError("Clase no disponible.", 404);
      if (current.students.some((s) => s.key === key || (account && s.account === account)))
        throw new RequestError(
          "Ese nombre ya está en uso. Añade una inicial o utiliza tu PIN.",
          409,
        );
      if (current.students.length >= 50)
        throw new RequestError("La clase ya tiene 50 alumnos.", 409);
      return { ...current, students: [...current.students, student] };
    },
    50,
  );
  return { room: joined, student, pin: account ? undefined : secret };
}
