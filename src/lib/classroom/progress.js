import { createHash } from "node:crypto";
import { store } from "../db.js";
import { RequestError } from "../request-error.js";
import { closed, released } from "./assignments.js";
import { requireTeacher, validId } from "./rooms.js";

// Hash the same visible state on initial render and while polling. Changes
// to an unfinished answer that leave the count unchanged need no refresh.
export function progressToken(rooms, tasks, works) {
  const ordered = (rows) => rows.sort(([a], [b]) => a.localeCompare(b));
  const state = [
    ordered(rooms.map((r) => [r._id, r.v])),
    ordered(tasks.map((t) => [t._id, t.v, !!closed(t), !!released(t)])),
    ordered(works.map((w) => [w._id, w.answered, w.submitted ? w.v : null])),
  ];
  return createHash("sha256").update(JSON.stringify(state)).digest("base64url");
}

const taskFields = { room: 1, v: 1, deadline: 1, closed: 1, feedback: 1, released: 1 };
const progressFields = { v: 1, answered: 1, submitted: 1 };

// Batch the overview across rooms instead of two queries for every class.
// Only the latest assignment per room contributes to the overview.
export async function dashboardData(rooms, selected = null, polling = false) {
  if (!rooms.length) return { tasks: [], works: [] };
  const db = store();
  const room = { $in: rooms.map((r) => r._id) };
  const tasks = await db.list(
    "assignments",
    { room },
    "created",
    0,
    polling ? taskFields : { ...taskFields, audience: 1, title: 1, "tasks.id": 1 },
  );
  const latest = new Map();
  for (const task of tasks) {
    if (!latest.has(task.room)) latest.set(task.room, task._id);
  }
  if (selected && !tasks.some((t) => t._id === selected)) {
    throw new RequestError("Tarea no disponible.", 404);
  }
  const ids = selected ? [selected] : [...latest.values()];
  const works = ids.length
    ? await db.list(
        "classWork",
        { room, assignment: { $in: ids } },
        "started",
        0,
        polling ? progressFields : { ...progressFields, room: 1, task: 1, student: 1, score: 1 },
      )
    : [];
  return { tasks, works };
}

export async function pollProgress(user, room, assignment) {
  requireTeacher(user);
  const filter = { teacher: user._id };
  if (room) filter._id = validId(room);
  const rooms = await store().list("classes", filter, "created", 0, { v: 1 });
  if (room && !rooms.length) throw new RequestError("Clase no disponible.", 404);
  const { tasks, works } = await dashboardData(
    rooms,
    room && assignment ? validId(assignment) : null,
    true,
  );
  return { token: progressToken(rooms, tasks, works) };
}
