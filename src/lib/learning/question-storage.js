import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import mongoose from "mongoose";
import { readRevision } from "../admin/revision-storage.js";

const { BSON } = mongoose.mongo;
const maxBytes = 16 * 1024 * 1024;
const isWork = (name) => name === "attempts" || name === "classWork";

// Cache only the image index. Neither pupil records nor answers are shared.
// Revision hashes are immutable, including after another edition is published.
function imageIndex(db) {
  const cache = new Map();

  async function load(hash) {
    const row = await db.get("revisions", hash);
    const pack = await readRevision(row, db);
    if (!pack) return new Map();
    if (createHash("sha256").update(JSON.stringify(pack)).digest("hex") !== hash) {
      throw new Error("Revisión de imágenes dañada.");
    }
    return new Map(
      pack.questions.filter((q) => typeof q.image === "string").map((q) => [q.id, q.image]),
    );
  }

  return async (hash) => {
    if (!cache.has(hash)) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value);
      cache.set(hash, load(hash));
    }
    const pending = cache.get(hash);
    try {
      return await pending;
    } catch (error) {
      if (cache.get(hash) === pending) cache.delete(hash);
      throw error;
    }
  };
}

export function questionStorage(db) {
  const imagesFor = imageIndex(db);

  async function encode(row) {
    const { questions, revision } = row;
    if (!Array.isArray(questions) || !questions.length) return row;
    const snapshot = { questions };
    if (revision && questions.some((q) => q.image)) {
      const images = await imagesFor(revision);
      const indices = [];
      snapshot.questions = questions.map((q, index) => {
        if (!q.image || q.image !== images.get(q.id)) return q;
        indices.push(index);
        return { ...q, image: null };
      });
      if (indices.length) snapshot.images = { revision, indices };
    }

    // Use the driver's normal treatment of undefined fields. The whole frozen
    // layout is saved, including random option IDs, order and generated cards.
    const bytes = BSON.serialize(snapshot, { ignoreUndefined: false });
    if (bytes.length > maxBytes) return row;
    const compressed = gzipSync(bytes, { level: 9 });
    // The BSON field name and type tag are identical in size. A binary value
    // adds five bytes for its size and subtype. Keep small arrays as-is.
    if (compressed.length + 5 >= BSON.calculateObjectSize(questions)) return row;
    return { ...row, questions: compressed };
  }

  async function decode(row) {
    const value = row?.questions;
    if (value == null || Array.isArray(value)) return row;
    const bytes = value instanceof BSON.Binary ? value.value() : value;
    const { questions, images } = BSON.deserialize(
      gunzipSync(bytes, { maxOutputLength: maxBytes }),
    );
    if (!Array.isArray(questions)) throw new Error("Ejercicio dañado.");
    if (images) {
      if (row.revision && row.revision !== images.revision) {
        throw new Error("La revisión de este ejercicio no coincide.");
      }
      const originals = await imagesFor(images.revision);
      for (const index of images.indices) {
        const q = questions[index];
        const image = originals.get(q.id);
        if (!image) throw new Error("Falta una imagen del ejercicio.");
        q.image = image;
      }
    }
    return { ...row, questions };
  }

  return { encode, decode };
}

// Keep the same field for both storage formats so existing projections such
// as { questions: 0 } omit all question data from registers and exports.
export function withQuestionStorage(db) {
  const { encode, decode } = questionStorage(db);
  return {
    ...db,
    async get(name, id) {
      const row = await db.get(name, id);
      return isWork(name) ? decode(row) : row;
    },
    async list(name, ...args) {
      const rows = await db.list(name, ...args);
      return isWork(name) ? Promise.all(rows.map(decode)) : rows;
    },
    async save(name, doc, version = 0) {
      if (!isWork(name)) return db.save(name, doc, version);
      const stored = await encode(doc);
      const saved = await db.save(name, stored, version);
      return stored === doc ? saved : { ...saved, questions: doc.questions };
    },
    async saveProgress(name, doc) {
      if (!isWork(name)) throw new Error("Invalid progress collection");
      if (db.saveProgress) return db.saveProgress(name, doc);
      return this.save(name, doc, doc.v);
    },
    async insertMissing(name, documents) {
      if (!isWork(name)) return db.insertMissing(name, documents);
      return db.insertMissing(name, await Promise.all(documents.map(encode)));
    },
  };
}
