import { attachTracks, downloadTracks, splitTracks, uploadTracks } from "./audio-storage.js";
import { cloudReady } from "./media.js";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

// Only the MongoDB representation changes. The digest and admin export always
// refer to the fully assembled, original JSON with its original property order.
export function storeRevision(row, source = undefined) {
  const { pack, ...metadata } = row;
  if (pack.kind === "lesson" && (pack.questions.length >= 200 || source?.key === row.key)) {
    return { ...metadata, gzip: gzipSync(JSON.stringify(pack)).toString("base64") };
  }
  if (
    !source ||
    source.key !== row.key ||
    source._id === row._id ||
    source.audioSource ||
    pack.kind !== "paper"
  )
    return row;

  // Historical papers may share tracks with one immutable, self-contained paper.
  // Only byte-identical tracks can be replaced by their position in that paper.
  const tracks = new Map();
  source.pack?.questions.forEach((question, index) => {
    if (question.audio) tracks.set(question.audio, index);
  });
  let saved = 0;
  const questions = pack.questions.map((question) => {
    if (!tracks.has(question.audio)) return question;
    saved += question.audio.length;
    return { ...question, audio: tracks.get(question.audio) };
  });
  if (!saved) return row;
  return {
    ...metadata,
    audioSource: source._id,
    gzip: gzipSync(JSON.stringify({ ...pack, questions })).toString("base64"),
  };
}

export async function prepareRevision(
  row,
  source = undefined,
  send = cloudReady() ? uploadTracks : null,
) {
  if (!send || row.pack.kind !== "paper" || !row.pack.questions.some((q) => q.audio)) {
    return storeRevision(row, source);
  }
  const { pack, ...metadata } = row;
  const { skeleton, bytes } = splitTracks(pack);
  const audioFile = await send(bytes);
  return {
    ...metadata,
    gzip: gzipSync(JSON.stringify(skeleton)).toString("base64"),
    audioFile,
  };
}

export async function readRevision(row, db, download = downloadTracks) {
  if (row?.pack || !row?.gzip) return row?.pack;
  const json = gunzipSync(Buffer.from(row.gzip, "base64"), { maxOutputLength: 16777216 });
  const pack = JSON.parse(json.toString("utf8"));
  if (row.audioFile) {
    attachTracks(pack, await download(row.audioFile));
  } else if (row.audioSource) {
    const source = await db.get("revisions", row.audioSource);
    if ((!source?.pack && !source?.audioFile) || source.key !== row.key || source.audioSource) {
      throw new Error("Falta la revisión de audio.");
    }
    // An older reference may still point at a migrated recording.
    const original = await readRevision(source, db, download);
    for (const question of pack.questions) {
      if (Number.isInteger(question.audio)) {
        question.audio = original.questions[question.audio]?.audio;
      }
    }
  }
  if (createHash("sha256").update(JSON.stringify(pack)).digest("hex") !== row._id) {
    throw new Error("Revisión dañada.");
  }
  return pack;
}
