import { readVersioned } from "./versioned.js";
import { byDifficulty } from "../classroom/planning.js";
import { readRevision, prepareRevision } from "./revision-storage.js";
import { isJunior, juniorLevels, juniorRoutes } from "../learning/juniors.js";
import { formats } from "../learning/exercises.js";
import { getCover } from "./media.js";
import { siteFields } from "./site.js";
import { differences } from "./diff.js";

import { createHash, randomUUID } from "node:crypto";
import { store, conflict } from "../db.js";
import { RequestError } from "../request-error.js";

import { can } from "./definitions.js";
import { parsePack, validateBatch } from "./validation.js";

const digest = (p) => createHash("sha256").update(JSON.stringify(p)).digest("hex");
export function describe(pack) {
  const t = pack.topic || pack;
  return {
    id: t.id,
    slug: t.slug || t.id,
    kind: pack.kind,
    title: t.title,
    access: t.access,
    module: t.module,
    level:
      t.level ||
      (isJunior(t.route) ? Object.keys(juniorLevels)[juniorRoutes.indexOf(t.route)] : undefined) ||
      (Number(t.id.slice(1)) <= 12 ? "Bases" : "A2"),
    minutes: t.minutes || 8,
    order: t.order ?? (Number(t.id.slice(1)) || 100),
    routes: t.routes || [t.route || t.id],
    count: pack.questions?.length || 0,
    ...(pack.kind === "lesson"
      ? {
          ...(t.level && Object.hasOwn(juniorLevels, t.level) && { byStage: byDifficulty(pack) }),
          formats: pack.patterns
            ? Object.keys(formats)
            : [
                ...new Set(
                  [...pack.questions, ...(pack.drills || [])]
                    .filter((q) => q.stage !== "selfTest")
                    .map((q) => q.type),
                ),
              ],
        }
      : {}),
    ...(pack.kind === "paper" &&
      pack.questions[0]?.play && { activity: pack.questions[0].play.kind }),
    ...(pack.training ? { training: pack.training, deck: pack.deck } : {}),
    ...(pack.mock ? { mock: pack.mock } : {}),
    ...(pack.component !== undefined ? { component: pack.component } : {}),
    ...(pack.questions?.some((q) => q.audio) ? { hasAudio: true } : {}),
    description: t.description,
    hash: digest(pack),
  };
}
export async function catalogue() {
  const doc = await store().get("catalogues", "main");
  if (!doc) throw new RequestError("El catálogo no está disponible.", 503);
  return doc;
}
// Published and draft pointers are read fresh. The snapshots they point to
// are immutable and addressed by the SHA-256 digest of their contents.
const snapshots = new WeakMap();
const maxSnapshots = 80;
export async function revision(hash) {
  const db = store();
  if (!snapshots.has(db)) snapshots.set(db, new Map());
  const entries = snapshots.get(db);
  let pending = entries.get(hash);
  if (pending) entries.delete(hash);
  else {
    pending = db.get("revisions", hash).then(async (row) => {
      const pack = await readRevision(row, db);
      if (!pack) throw new RequestError("No se encuentra esta revisión.", 404);
      return pack;
    });
  }
  entries.set(hash, pending);
  if (entries.size > maxSnapshots) entries.delete(entries.keys().next().value);
  try {
    // Editors and exercise builders may modify their own copy.
    return structuredClone(await pending);
  } catch (error) {
    if (entries.get(hash) === pending) entries.delete(hash);
    throw error;
  }
}
async function archive(p, previousHash = undefined) {
  const d = describe(p);
  if (!(await store().get("revisions", d.hash))) {
    // Reuse unchanged clips even when editors publish several text-only updates.
    // Always reference the self-contained revision directly.
    let source;
    if (previousHash && p.kind === "paper" && d.hasAudio) {
      source = await store().get("revisions", previousHash);
      if (source?.audioSource) source = await store().get("revisions", source.audioSource);
    }
    try {
      await store().save(
        "revisions",
        await prepareRevision({ _id: d.hash, key: d.id, pack: p, created: Date.now() }, source),
      );
    } catch (e) {
      if (e.status !== 409) throw e;
    }
  }
  return d;
}
export async function published(doc, fields = siteFields()) {
  const all = Object.values(doc.items)
    .flatMap((i) => (i.live ? [i.live] : []))
    .sort((a, b) => a.order - b.order);
  const [profiles, settings] = await Promise.all([
    Promise.all(all.filter((d) => d.kind === "route").map((d) => revision(d.hash))),
    fields,
  ]);
  return {
    profiles,
    settings,
    lessons: all.filter((d) => d.kind === "lesson"),
    papers: all.filter((d) => d.kind === "paper"),
  };
}
export async function readPublished() {
  const [doc, fields] = await Promise.all([readVersioned(store(), "catalogues"), siteFields()]);
  if (!doc) throw new RequestError("El catálogo no está disponible.", 503);
  return published(doc, fields);
}
export function authorize(user, task) {
  if (!user || !can(user, task)) throw new RequestError("Acceso restringido.", 403);
}
function checkDuplicates(doc, infos) {
  const after = Object.fromEntries(Object.values(doc.items).map((i) => [i.draft.id, i.draft]));
  for (const d of infos) {
    const old = after[d.id];
    if (
      (old && old.kind !== d.kind) ||
      Object.values(doc.items).some(
        (i) => i.live?.kind === d.kind && i.live.slug === d.slug && i.live.id !== d.id,
      )
    )
      throw new RequestError("Identificador o URL ya en uso · " + d.slug);
    after[d.id] = d;
  }
  const slugs = Object.values(after).map((d) => d.kind + "/" + d.slug);
  if (new Set(slugs).size !== slugs.length) throw new RequestError("La URL ya existe.");
}
export async function preview(user, raw, mode = "create", commit = null, version = undefined) {
  authorize(user, "edit");
  const doc = await catalogue();
  if (version !== undefined && doc.v !== version) conflict();
  const { profiles } = await published(doc);
  const packs = validateBatch(parsePack(raw), profiles);
  if (packs[0].kind === "paper") {
    for (const q of packs[0].questions) {
      if (q.imageId && (await getCover(q.imageId)).url !== q.image)
        throw new RequestError("Imagen desconocida · " + q.id, 422);
    }
  }
  const infos = packs.map(describe);
  checkDuplicates(doc, infos);
  const changes = infos.map((info) => {
    const old = doc.items[info.id]?.draft;
    const state = !old
      ? "nuevo"
      : old.hash === info.hash
        ? "sin cambios"
        : mode === "update"
          ? "actualizado"
          : "conflicto";
    return {
      id: info.id,
      title: info.title.es || info.title,
      state,
      before: old?.hash,
      after: info.hash,
    };
  });
  const token = digest([doc.v, raw, mode, user._id]);
  if (!commit) {
    const samples = [];
    for (const [i, c] of changes.entries()) {
      if (samples.length >= 10) break;
      if (c.before && c.state !== "sin cambios")
        samples.push({ id: c.id, fields: differences(await revision(c.before), packs[i]) });
    }
    return { token, changes, samples };
  }
  if (commit !== token || changes.some((c) => c.state === "conflicto")) conflict();
  if (changes.every((c) => c.state === "sin cambios")) return { changes, unchanged: true };
  const before = {};
  for (const [i, pack] of packs.entries()) {
    if (changes[i].state === "sin cambios") continue;
    const info = await archive(pack, changes[i].before);
    const current = doc.items[info.id];
    before[info.id] = current || null;
    doc.items[info.id] = { live: current?.live || null, draft: info, status: "draft" };
  }
  const id = randomUUID();
  await store().save("imports", {
    _id: id,
    before,
    changes,
    token,
    actor: user._id,
    created: Date.now(),
  });
  await commitCatalogue(doc, user, "import", id);
  return { id, changes };
}
async function commitCatalogue(doc, user, action, ref) {
  const event = {
    _id: randomUUID(),
    actor: user._id,
    created: Date.now(),
    action,
    ref,
    previous: doc.audit || null,
    revision: doc.v + 1,
  };
  await store().save("audit", event);
  await store().save(
    "catalogues",
    { ...doc, audit: event._id, lastImport: action === "import" ? ref : null },
    doc.v,
  );
}
export async function editorial(user, input) {
  const doc = await catalogue();
  if (input.version !== doc.v) conflict();
  const { action, id } = input;
  authorize(user, action === "publish" ? "review" : "edit");
  if (action === "undo") {
    if (!id || doc.lastImport !== id) conflict();
    const batch = await store().get("imports", id);
    for (const [key, value] of Object.entries(batch.before)) {
      if (value) doc.items[key] = value;
      else delete doc.items[key];
    }
  } else {
    const item = Object.hasOwn(doc.items, id) && doc.items[id];
    if (!item) throw new RequestError("Registro desconocido.");
    const pack = await revision(item.draft.hash);
    validateBatch(pack, (await published(doc)).profiles);
    if (action === "review") item.status = "review";
    else if (action === "publish" && item.status === "review" && input.confirmed === true) {
      checkDuplicates(doc, [item.draft]);
      if (item.live && item.live.hash !== item.draft.hash)
        await archive(await revision(item.live.hash));
      item.live = item.draft;
      item.status = "published";
      item.reviewedAt = Date.now();
      item.reviewer = user._id;
    } else throw new RequestError("Revisa ambos idiomas y las respuestas antes de publicar.");
  }
  await commitCatalogue(doc, user, action, id || "settings");
  return { ok: true };
}
