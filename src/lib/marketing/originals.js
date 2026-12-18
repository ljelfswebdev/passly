import { createHash } from "node:crypto";
import { store } from "../db.js";
import { collection } from "./control.js";

// Original media is stored separately so dashboard queries never return
// multi-megabyte files. Only a server-side import can attach originals.
export async function originalFile(draft, index, env = process.env) {
  const digest = draft.originals?.[index];
  if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) return null;
  const file = await store().get(collection("originals", env), digest);
  if (!file?.data) return null;
  const bytes = file.data instanceof Uint8Array ? file.data : file.data.value();
  return createHash("sha256").update(bytes).digest("hex") === digest ? bytes : null;
}

export function sameArtwork(previous, draft) {
  const fields = ["design", "focus", "title", "card", "answer", "explanation", "options"];
  return fields.every((key) => JSON.stringify(previous[key]) === JSON.stringify(draft[key]));
}
