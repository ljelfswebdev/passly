import { validateChallenges } from "./challenges.js";
import { validateAdventures } from "./adventures.js";
import { readRevision, prepareRevision } from "./revision-storage.js";
import {
  validateJuniors,
  validateListeningControls,
  validateTeacherEnglish,
  validateStudio,
  searchCopy,
} from "./structure.js";
import { validateClassroom, structure, validatePricing, validateSkills } from "./structure.js";
import { createHash } from "node:crypto";
import { store } from "../db.js";
import { RequestError } from "../request-error.js";
import { validateBatch } from "./validation.js";
import { describe } from "./catalogue.js";
import { can } from "./definitions.js";

async function backupIndex(user) {
  if (!can(user, "settings")) throw new RequestError("Acceso restringido.", 403);
  const db = store();
  const [doc, site, posts, media] = await Promise.all([
    db.get("catalogues", "main"),
    db.get("site", "main"),
    db.list("posts", {}, "updated", 0, { updatedBy: 0 }),
    db.list("media", {}, "created", 0),
  ]);
  const items = Object.fromEntries(
    Object.entries(doc.items).map(([k, { live, draft, status }]) => [k, { live, draft, status }]),
  );
  const ids = [
    ...new Set(
      Object.values(items)
        .flatMap((i) => [i.live?.hash, i.draft?.hash])
        .filter(Boolean),
    ),
  ];
  return {
    ids,
    header: {
      format: "politest-1",
      fields: site.fields,
      diagnostic: site.diagnostic,
      ...(site.challenges && { challenges: site.challenges }),
      ...(site.adventures && { adventures: site.adventures }),
      items,
      posts,
      media: media.map(({ _id, kind, url, publicId }) => ({ _id, kind, url, publicId })),
    },
  };
}

// Read immutable revisions in batches. Keep the same export format for the CLI and the browser.
async function* chunks(ids) {
  const db = store();
  for (let offset = 0; offset < ids.length; offset += 8) {
    const rows = await Promise.all(
      ids.slice(offset, offset + 8).map(async (id) => {
        const row = await db.get("revisions", id);
        if (!row) throw new RequestError("Revisión no disponible.", 409);
        const { _id, key } = row;
        const pack = await readRevision(row, db);
        return { _id, key, pack };
      }),
    );
    yield* rows;
  }
}
export async function exportContent(user) {
  const { header, ids } = await backupIndex(user);
  const revisions = [];
  for await (const row of chunks(ids)) revisions.push(row);
  return { ...header, revisions };
}

export async function downloadContent(user) {
  const { header, ids } = await backupIndex(user);
  const revisions = chunks(ids);
  const encoder = new TextEncoder();
  let first = true;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(JSON.stringify(header).slice(0, -1) + ',"revisions":['));
    },
    async pull(controller) {
      const { value, done } = await revisions.next();
      if (done) {
        controller.enqueue(encoder.encode("]}"));
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode((first ? "" : ",") + JSON.stringify(value)));
      first = false;
    },
    async cancel() {
      await revisions.return(undefined);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "Content-Disposition": 'attachment; filename="Passly-Catalogue.json"',
    },
  });
}

export function validateBackup(data) {
  const fail = () => {
    throw Error("Copia de contenido no válida.");
  };
  if (
    data.format !== "politest-1" ||
    !data.fields?.guest ||
    !data.fields?.member ||
    !data.diagnostic?.length ||
    !Array.isArray(data.posts) ||
    !Array.isArray(data.media)
  )
    fail();
  for (const [name, validate] of Object.entries(structure)) {
    if (!Object.hasOwn(data.fields, name)) fail();
    validate(data.fields[name]);
  }
  if (data.fields.forms?.items.some((f) => Object.hasOwn(f, "recipient"))) fail();
  if (data.challenges !== undefined) validateChallenges(data.challenges);
  if (data.adventures !== undefined) validateAdventures(data.adventures);
  if (data.fields.teacherEnglish !== undefined) validateTeacherEnglish(data.fields.teacherEnglish);
  if (data.fields.juniors !== undefined) validateJuniors(data.fields.juniors);
  if (data.fields.studio !== undefined) validateStudio(data.fields.studio);
  if (data.fields.classroom !== undefined) validateClassroom(data.fields.classroom);
  if (data.fields.pricing) validatePricing(data.fields.pricing);
  const mocks = data.fields.listings?.mocks;
  validateSkills(mocks);
  const validLabel = (value) =>
    typeof value === "string" && value.trim() && value.length <= 3000 && !/[<>]/.test(value);
  if (data.fields.general?.descriptor !== undefined && !validLabel(data.fields.general.descriptor))
    fail();
  if (data.fields.general?.search !== undefined) searchCopy(data.fields.general.search);
  const audioClock = data.fields.instructions?.audioClock;
  if (audioClock !== undefined && !validLabel(audioClock)) fail();
  if (
    data.revisions.some((r) => r.pack.mock) &&
    ![mocks?.nextPaper, mocks?.examProgress, mocks?.bankTitle].every(validLabel)
  )
    fail();
  if (
    data.revisions.some((r) => r.pack.questions?.some((q) => q.audioFrom)) &&
    !validLabel(data.fields.instructions?.related)
  )
    fail();
  const listening = data.fields.listings?.listening;
  validateListeningControls(listening);
  if (listening || data.revisions.some((row) => row.pack.questions?.some((q) => q.audio))) {
    const fields = [
      listening?.title,
      listening?.intro,
      listening?.label,
      listening?.tracks,
      ...["listenTwice", "transcript", "replay", "afterReview", "audioError"].map(
        (key) => data.fields.instructions?.[key],
      ),
    ];
    if (
      fields.some(
        (text) =>
          typeof text !== "string" || !text.trim() || text.length > 3000 || /[<>]/.test(text),
      )
    )
      fail();
  }
  const profiles = data.revisions.map((r) => r.pack).filter((p) => p.kind === "route");
  const media = new Map(data.media.map((image) => [image._id, image.url]));
  const hashes = new Map();
  for (const { _id, key, pack } of data.revisions) {
    if (
      createHash("sha256").update(JSON.stringify(pack)).digest("hex") !== _id ||
      key !== (pack.topic || pack).id
    )
      fail();
    validateBatch(pack, profiles);
    if (pack.kind === "paper") {
      for (const q of pack.questions) if (q.imageId && media.get(q.imageId) !== q.image) fail();
    }
    hashes.set(_id, pack);
  }
  const items = {};
  for (const [id, item] of Object.entries(data.items)) {
    if (!/^[a-z][a-z0-9-]+$/.test(id) || !["draft", "review", "published"].includes(item.status))
      fail();
    const resolve = (info) => {
      const pack = hashes.get(info.hash);
      if (!pack || (pack.topic || pack).id !== id) fail();
      return describe(pack);
    };
    items[id] = {
      draft: resolve(item.draft),
      live: item.live ? resolve(item.live) : null,
      status: item.status,
    };
  }
  return items;
}
// Only for an explicit, trusted export on a new database. Never overwrite an
// existing installation or populate content as a side effect of a page view.
export async function restoreContent(data) {
  const db = store();
  for (const c of ["catalogues", "site", "revisions", "posts", "media"])
    if ((await db.list(c, {}, "_id", 1)).length)
      throw new RequestError("La base de destino ya contiene datos.", 409);
  const items = validateBackup(data);
  const created = Date.now();
  for (const c of ["media", "posts", "revisions"]) {
    const documents = [];
    for (const row of data[c]) {
      const stored = c === "revisions" ? await prepareRevision(row) : row;
      documents.push({ created, ...stored, v: 1 });
    }
    if (documents.length) await db.insertMissing(c, documents);
  }
  await db.save("site", {
    _id: "main",
    fields: data.fields,
    diagnostic: data.diagnostic,
    ...(data.challenges && { challenges: data.challenges }),
    ...(data.adventures && { adventures: data.adventures }),
    updated: created,
  });
  await db.save("catalogues", { _id: "main", items });
  return Object.keys(items).length;
}
