// Keep one snapshot per store and editorial document. The version check runs
// on every read, including after updates from a different server or the CLI.
const snapshots = new WeakMap();

export async function readVersioned(db, name) {
  if (!["catalogues", "site"].includes(name)) throw new Error("Unsupported snapshot");
  if (!db.version) return db.get(name, "main");
  if (!snapshots.has(db)) snapshots.set(db, new Map());
  const entries = snapshots.get(db);
  const current = entries.get(name);
  if (current?.doc) {
    const version = await db.version(name, "main");
    if (version === current.doc.v) return structuredClone(current.doc);
  }

  let entry = entries.get(name);
  if (!entry?.pending) {
    entry = { pending: db.get(name, "main") };
    entries.set(name, entry);
  }
  try {
    const doc = await entry.pending;
    if (entries.get(name) === entry && Number.isSafeInteger(doc?.v)) {
      entries.set(name, { doc });
    }
    return structuredClone(doc);
  } finally {
    if (entries.get(name) === entry) entries.delete(name);
  }
}
