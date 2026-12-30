import { productionDeployment } from "./deployment.js";
import { withQuestionStorage } from "./learning/question-storage.js";
import mongoose from "mongoose";
import { RequestError } from "./request-error.js";
const state = (globalThis.politestDB ||= {});
export function databaseName(env = process.env) {
  const name = env.POLITEST_DATABASE || "cambridge";
  if (!/^(?:politest|cambridge)(?:[_-][a-z0-9_-]+)?$/.test(name))
    throw Error("POLITEST_DATABASE debe identificar una base de datos de la aplicación.");
  return name;
}
export async function dbConnect() {
  if (!process.env.MONGODB_URI) throw Error("MONGODB_URI missing");
  if (!state.pending) {
    state.pending = mongoose
      .connect(process.env.MONGODB_URI, {
        dbName: databaseName(),
        serverSelectionTimeoutMS: 4000,
        ...(productionDeployment()
          ? {
              tls: true,
              tlsAllowInvalidCertificates: false,
              tlsAllowInvalidHostnames: false,
            }
          : {}),
      })
      .then(async (m) => {
        const db = m.connection.db;
        await Promise.all([
          db.collection("users").createIndex({ email: 1 }, { unique: true }),
          db.collection("users").createIndex({ "billing.redemptions.code": 1, created: -1 }),
          db
            .collection("users")
            .createIndex({ "billing.customer": 1 }, { unique: true, sparse: true }),
          db
            .collection("users")
            .createIndex({ "billing.subscription": 1 }, { unique: true, sparse: true }),
          db.collection("classes").createIndex({ "students.account": 1 }),
          db.collection("classes").createIndex({ code: 1 }, { unique: true }),
          db.collection("classes").createIndex({ teacher: 1, created: -1 }),
          db.collection("classes").createIndex({ activeSlot: 1 }, { unique: true, sparse: true }),
          db.collection("assignments").createIndex({ room: 1, created: -1 }),
          db
            .collection("classWork")
            .createIndex({ room: 1, assignment: 1, student: 1, started: -1 }),
          db.collection("attempts").createIndex({ owner: 1, started: -1 }),
          db.collection("attempts").createIndex({ owner: 1, submitted: -1 }),
          db.collection("attempts").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
          db.collection("sessions").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
          db.collection("sessions").createIndex({ owner: 1 }),
          db.collection("securityEvents").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
          db.collection("securityEvents").createIndex({ created: -1 }),
          db.collection("reports").createIndex({ status: 1, created: -1 }),
          db.collection("submissions").createIndex({ created: -1, _id: -1 }),
          db.collection("submissions").createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
          db.collection("posts").createIndex({ state: 1, releaseAt: -1 }),
          db.collection("revisions").createIndex({ key: 1, created: -1 }),
          db.collection("events").createIndex({ status: 1, created: -1 }),
        ]);
        return m;
      })
      .catch((error) => {
        state.pending = null;
        throw Object.assign(
          new Error("Passly MongoDB · " + (error.code || error.name || "unavailable")),
          { code: error.code || error.name },
        );
      });
  }
  return state.pending;
}
export function conflict() {
  throw new RequestError("Hay cambios en otra pestaña. Recarga antes de continuar.", 409);
}
async function collection(name) {
  return (await dbConnect()).connection.db.collection(name);
}
export const mongoStore = withQuestionStorage({
  async insertMissing(name, documents) {
    const c = await collection(name);
    const result = await c.bulkWrite(
      documents.map((doc) => ({
        updateOne: { filter: { _id: doc._id }, update: { $setOnInsert: doc }, upsert: true },
      })),
    );
    return result.upsertedCount;
  },
  async version(name, id) {
    const row = await (
      await collection(name)
    ).findOne({ _id: id }, { projection: { v: 1, _id: 0 } });
    return row?.v;
  },
  async get(name, id) {
    return (await collection(name)).findOne({ _id: id });
  },
  async touchSession(id, now) {
    await (await collection("sessions")).updateOne({ _id: id }, { $max: { lastActive: now } });
  },
  async sessionWithUser(id) {
    // Fetch current access and version on every request in a single round trip.
    return (await collection("sessions"))
      .aggregate([
        { $match: { _id: id, expireAt: { $gt: new Date() } } },
        { $lookup: { from: "users", localField: "owner", foreignField: "_id", as: "user" } },
        { $unwind: "$user" },
      ])
      .next();
  },
  async list(name, filter = {}, sort = "created", limit = 10000, projection = undefined, skip = 0) {
    return (await collection(name))
      .find(filter, { projection })
      .sort(name === "submissions" ? { [sort]: -1, _id: -1 } : { [sort]: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();
  },
  async save(name, doc, version = 0) {
    const c = await collection(name);
    const next = { ...doc, v: version + 1 };
    try {
      if (!version) await c.insertOne(next);
      else if (!(await c.replaceOne({ _id: doc._id, v: version }, next)).matchedCount) conflict();
    } catch (err) {
      if (err.code === 11000) conflict();
      throw err;
    }
    return next;
  },
  async saveProgress(name, doc) {
    // The frozen questions never change during a PATCH. Leave their stored
    // representation in place and retain the normal optimistic version check.
    const { index, answers, assisted, checked, flags, lastActive } = doc;
    const fields = { index, answers, assisted, checked, flags, lastActive };
    if (doc.drafts) fields.drafts = doc.drafts;
    if (doc.casual && doc.repairs) fields.repairs = doc.repairs;
    if (name === "attempts" && doc.souvenir) fields.souvenir = doc.souvenir;
    if (name === "classWork") fields.answered = doc.answered;
    if (doc.lastRequest !== undefined) fields.lastRequest = doc.lastRequest;
    const result = await (
      await collection(name)
    ).updateOne({ _id: doc._id, v: doc.v }, { $set: fields, $inc: { v: 1 } });
    if (!result.matchedCount) conflict();
    return { ...doc, v: doc.v + 1 };
  },
  async remove(name, filter) {
    return (await collection(name)).deleteMany(filter);
  },
  async claim(from, owner) {
    await (
      await collection("attempts")
    ).updateMany({ owner: from }, { $set: { owner }, $unset: { expireAt: 1 }, $inc: { v: 1 } });
  },
});
export function store() {
  return globalThis.__politestTestAdapter ?? mongoStore;
}
export async function update(name, id, mutate, retries = 5) {
  for (let i = 0; i < retries; i++) {
    const doc = await store().get(name, id);
    if (!doc) throw new RequestError("No se encuentra el registro.", 404);
    const next = await mutate(doc);
    if (!next) return doc;
    try {
      return await store().save(name, next, doc.v);
    } catch (e) {
      if (e.status !== 409 || i === retries - 1) throw e;
      if (retries > 5)
        await new Promise((resolve) =>
          setTimeout(resolve, Math.random() * Math.min(250, 15 * (i + 1))),
        );
    }
  }
}
