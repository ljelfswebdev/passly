import { withQuestionStorage } from "../src/lib/learning/question-storage.js";
import { testData } from "./fixtures.js";
import { conflict } from "../src/lib/db.js";
export function testStore({ empty = false, posts = false, payments = false } = {}) {
  const collections = {};
  function table(name) {
    return (collections[name] ||= new Map());
  }
  if (payments) {
    for (const mode of ["live", "test"]) {
      const key = "payments-" + mode;
      table("settings").set(key, { _id: key, v: 1, enabled: true });
    }
  }
  if (!empty) {
    const data = testData();
    table("catalogues").set("main", { _id: "main", items: data.items, v: 0 });
    table("site").set("main", {
      _id: "main",
      fields: data.fields,
      diagnostic: data.diagnostic,
      ...(data.challenges && { challenges: data.challenges }),
      ...(data.adventures && { adventures: data.adventures }),
      v: 1,
    });
    for (const r of data.revisions) table("revisions").set(r._id, r);
    if (posts) for (const p of data.posts) table("posts").set(p._id, p);
  }
  function matches(doc, query) {
    return Object.entries(query).every(([k, v]) => {
      if (k === "students.account") return doc.students.some((s) => s.account === v);
      if (k === "billing.redemptions.code") {
        const rows = doc.billing?.redemptions || [];
        return typeof v === "string"
          ? rows.some((entry) => entry.code === v)
          : rows.length > 0 === v.$exists;
      }
      const value = k.split(".").reduce((o, p) => o?.[p], doc);
      if (Array.isArray(v?.$in)) return v.$in.includes(value);
      return v && typeof v === "object" && "$lte" in v ? value <= v.$lte : value === v;
    });
  }
  return withQuestionStorage({
    async insertMissing(name, documents) {
      const c = table(name);
      const previous = c.size;
      for (const doc of documents) if (!c.has(doc._id)) c.set(doc._id, structuredClone(doc));
      return c.size - previous;
    },
    async version(name, id) {
      return table(name).get(id)?.v;
    },
    async get(name, id) {
      return structuredClone(table(name).get(id)) || null;
    },
    async touchSession(id, now) {
      const row = table("sessions").get(id);
      if (row) row.lastActive = Math.max(now, row.lastActive);
    },
    async sessionWithUser(id) {
      const session = await this.get("sessions", id);
      return session ? { ...session, user: await this.get("users", session.owner) } : null;
    },
    async list(name, filter = {}, sort = "created", n = 0, projection = {}, skip = 0) {
      const rows = [...table(name).values()]
        .filter((d) => matches(d, filter))
        .sort((a, b) => b[sort] - a[sort]);
      return structuredClone(rows.slice(skip, n ? skip + n : rows.length)).map((row) => {
        for (const [k, v] of Object.entries(projection)) if (!v) delete row[k];
        return row;
      });
    },
    async save(name, doc, v = 0) {
      const c = table(name);
      if (
        (c.get(doc._id)?.v || 0) !== v ||
        (name === "users" &&
          [...c.values()].some((u) => u.email === doc.email && u._id !== doc._id))
      )
        conflict();
      const next = { ...doc, v: v + 1 };
      c.set(doc._id, structuredClone(next));
      return next;
    },
    async remove(name, filter) {
      for (const [id, d] of table(name)) if (matches(d, filter)) table(name).delete(id);
    },
    async claim(from, owner) {
      for (const a of table("attempts").values())
        if (a.owner === from) {
          a.owner = owner;
          delete a.expireAt;
          a.v++;
        }
    },
  });
}
