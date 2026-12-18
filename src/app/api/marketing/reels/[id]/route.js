import { session } from "@/lib/auth";
import { can } from "@/lib/admin/definitions";
import { collection } from "@/lib/marketing/control";
import { originalFile } from "@/lib/marketing/originals";
import { shareable } from "@/lib/marketing/instagram";
import { store } from "@/lib/db";
import { renderReel } from "@/lib/marketing/reel-video";

export const maxDuration = 100;

// Video players request multiple byte ranges. Reuse one encoding per draft
// version within this worker, but recheck access on every request.
const clips = new Map();
function video(doc) {
  const key = doc._id + ":" + doc.v;
  for (const [id, entry] of clips) {
    if (entry.until <= Date.now()) clips.delete(id);
  }
  if (!clips.has(key)) {
    if (clips.size >= 4) clips.delete(clips.keys().next().value);
    const pending = renderReel(doc).catch((error) => {
      clips.delete(key);
      throw error;
    });
    clips.set(key, { pending, until: Date.now() + 300000 });
  }
  return clips.get(key).pending;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const ticket = query.get("ticket");
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  const missing = () => new Response(null, { status: 404, headers });
  if (!/^[a-f0-9-]{36}$/.test(id)) return missing();
  if (!ticket && !can((await session()).user, "settings")) return missing();
  const doc = await store().get(collection("drafts"), id);
  if (doc?.kind !== "social" || doc.design !== "reel") return missing();
  if (ticket && !shareable(doc, ticket, Date.now())) return missing();
  if (query.has("v") && query.get("v") !== String(doc.v)) return missing();
  const bytes = doc.originals ? await originalFile(doc, 0) : await video(doc);
  if (!bytes) return missing();
  const total = bytes.length;
  const range = request.headers.get("range");
  let start = 0;
  let end = total - 1;
  headers["Content-Type"] = "video/mp4";
  headers["Accept-Ranges"] = "bytes";
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    }
    if (!match || start > end) {
      headers["Content-Range"] = "bytes */" + total;
      return new Response(null, { status: 416, headers });
    }
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + total;
  }
  headers["Content-Length"] = String(end - start + 1);
  return new Response(request.method === "HEAD" ? null : bytes.subarray(start, end + 1), {
    status: range ? 206 : 200,
    headers,
  });
}
