import { endpoint } from "@/lib/api";
import { recordingFor } from "@/lib/learning/recording";

export const GET = endpoint(async ({ owner, user, params, request }) => {
  const data = await recordingFor(params.id, params.question, owner, user);
  const size = data.length;
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": "audio/mpeg",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  });
  const range = request.headers.get("range");
  let start = 0;
  let end = size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
      if (match[1] && match[2]) end = Math.min(Number(match[2]), end);
    }
    if (!match || start > end) {
      headers.set("Content-Range", "bytes */" + size);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  headers.set("Content-Length", String(end - start + 1));
  // Full listening papers exceed the buffered response limit on Vercel.
  let cursor = start;
  const audio = new ReadableStream({
    pull(controller) {
      const next = Math.min(cursor + 64 * 1024, end + 1);
      controller.enqueue(data.subarray(cursor, next));
      cursor = next;
      if (cursor > end) controller.close();
    },
  });
  return new Response(audio, { status: range ? 206 : 200, headers });
});
