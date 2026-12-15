import { store, conflict } from "../db.js";
import { RequestError } from "../request-error.js";
import { authorize } from "../admin/catalogue.js";

import { getCover } from "../admin/media.js";
import { artwork, categories, certificates, fromMadrid } from "./shared.js";
const collection = "posts";
export async function publicPosts(now) {
  return store().list(
    collection,
    { state: "release", releaseAt: { $lte: now } },
    "releaseAt",
    10000,
    { updatedBy: 0 },
  );
}
export async function findPost(slug, now) {
  const p = await store().get(collection, slug);
  if (p?.state !== "release" || !(p.releaseAt <= now)) return null;
  return p;
}
export async function blogIndex(user) {
  authorize(user, "edit");
  return store().list(collection, {}, "updated");
}
export async function getDraft(user, id) {
  authorize(user, "edit");
  return store().get(collection, id);
}
function text(input, limit, required = true) {
  if (typeof input !== "string" || input.length > limit || (required && !input.trim()))
    throw new RequestError("Revisa los campos obligatorios y los límites de texto.", 422);
  return input.trim();
}
export async function savePost(user, input, now = Date.now()) {
  authorize(user, "edit");
  const { _id, version, category, exam, art, action } = input;
  if (
    typeof _id !== "string" ||
    _id.length > 90 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(_id) ||
    _id === "new"
  )
    throw new RequestError("Escribe una URL con letras minúsculas, números y guiones.", 422);
  if (
    !Number.isSafeInteger(version) ||
    version < 0 ||
    !["draft", "schedule", "publish", "save", "archive"].includes(action)
  )
    throw new RequestError("Acción no válida.", 422);
  const previous = await store().get(collection, _id);
  if (previous && !version) throw new RequestError("La URL ya existe.", 409);
  if ((previous?.v ?? 0) !== version) conflict();
  if (action !== "draft" || previous?.state === "release") authorize(user, "review");
  if (action === "archive") {
    if (!previous) throw new RequestError("Registro desconocido.", 404);
    return store().save(
      collection,
      { ...previous, state: "archived", updatedBy: user._id, updated: now },
      version,
    );
  }
  if (
    typeof category !== "string" ||
    typeof exam !== "string" ||
    typeof art !== "string" ||
    !Object.hasOwn(categories, category) ||
    !Object.hasOwn(certificates, exam) ||
    !Object.hasOwn(artwork, art)
  )
    throw new RequestError("Revisa el tema, el certificado y la ilustración.", 422);
  const release = action !== "draft";
  let releaseAt = null;
  if (action === "publish") releaseAt = now;
  if (action === "save") {
    if (previous?.state !== "release") throw new RequestError("Acción no válida.", 422);
    releaseAt = previous.releaseAt;
  }
  if (action === "schedule") {
    releaseAt = fromMadrid(input.date);
    if (!releaseAt || releaseAt <= now)
      throw new RequestError(
        "Elige una fecha futura válida de Madrid. Evita la hora del cambio de horario.",
        422,
      );
  }
  const post = {
    _id,
    category,
    exam,
    art,
    releaseAt,
    state: release ? "release" : "draft",
    title: text(input.title, 140),
    excerpt: text(input.excerpt, 320, release),
    author: text(input.author, 70),
    body: text(input.body, 50000, release),
    cover: await getCover(input.coverId ?? null),
    updatedBy: user._id,
    created: previous?.created ?? now,
    updated: now,
  };
  return store().save(collection, post, version);
}
