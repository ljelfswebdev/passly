import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { RequestError } from "../request-error.js";
import { cloudReady, siteFolder } from "./media.js";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const type = { resource_type: "raw", type: "authenticated" };
const unavailable = () => new RequestError("Grabación no disponible.", 503);
const maxBytes = 16 * 1024 * 1024;

function location(sha, env) {
  if (!/^[a-f0-9]{64}$/.test(sha)) throw unavailable();
  return siteFolder(env).replace(/\/portada$/, "/audio/") + sha + ".json.gz";
}

export async function downloadTracks(file, env = process.env) {
  const enabled = env.PASSLY_AUDIO_READ === "1" ? { ...env, POLITEST_DISABLE_EXTERNAL: "0" } : env;
  if (!cloudReady(enabled) || !Number.isSafeInteger(file.version)) throw unavailable();
  const { v2 } = await import("cloudinary");
  const url = v2.utils.private_download_url(location(file.sha, env), undefined, {
    ...type,
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_secret: env.CLOUDINARY_API_SECRET,
    api_key: env.CLOUDINARY_API_KEY,
    expires_at: Math.floor(Date.now() / 1000) + 60,
  });
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      redirect: "error",
    });
    if (!response.ok || Number(response.headers.get("content-length")) > maxBytes)
      throw unavailable();
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes || digest(bytes) !== file.sha) throw unavailable();
    return bytes;
  } catch {
    throw unavailable();
  }
}

export async function uploadTracks(bytes, env = process.env) {
  if (!cloudReady(env) || bytes.length > maxBytes) throw unavailable();
  const { v2 } = await import("cloudinary");
  const sha = digest(bytes);
  const id = location(sha, env);
  const result = await new Promise((resolve, reject) => {
    const stream = v2.uploader.upload_stream(
      {
        ...type,
        public_id: id,
        overwrite: false,
        timeout: 60000,
        cloud_name: env.CLOUDINARY_CLOUD_NAME,
        api_key: env.CLOUDINARY_API_KEY,
        api_secret: env.CLOUDINARY_API_SECRET,
      },
      (error, value) => (error ? reject(unavailable()) : resolve(value)),
    );
    stream.on("error", () => reject(unavailable()));
    stream.end(bytes);
  });
  if (result?.public_id !== id || !Number.isSafeInteger(result.version)) throw unavailable();
  const file = { sha, version: result.version };
  // Do not commit a reference unless authenticated delivery returns the original bytes.
  if (!(await downloadTracks(file, env)).equals(bytes)) throw unavailable();
  return file;
}

// Only audio leaves the application. No prompts, answers or account information.
export function splitTracks(pack) {
  const tracks = [];
  const add = (audio) => tracks.push(audio) - 1;
  const skeleton = {
    ...pack,
    questions: pack.questions.map((q) => (q.audio ? { ...q, audio: add(q.audio) } : q)),
  };
  if (pack.programme) {
    skeleton.programme = { ...pack.programme, cues: pack.programme.cues.map(add) };
  }
  return { skeleton, bytes: gzipSync(JSON.stringify(tracks)) };
}

export function attachTracks(pack, bytes) {
  const tracks = JSON.parse(gunzipSync(bytes, { maxOutputLength: maxBytes }).toString("utf8"));
  for (const q of pack.questions) {
    if (Number.isInteger(q.audio)) q.audio = tracks[q.audio];
  }
  if (pack.programme) pack.programme.cues = pack.programme.cues.map((i) => tracks[i]);
}
