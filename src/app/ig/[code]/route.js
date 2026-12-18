import { visitLink } from "@/lib/marketing/attribution";

export async function GET(request, { params }) {
  const { code } = await params;
  const headers = request.headers;
  const preview =
    request.method !== "GET" ||
    headers.has("next-router-prefetch") ||
    /prefetch/i.test(headers.get("purpose") || "") ||
    /bot|crawler|spider|facebookexternalhit|preview/i.test(headers.get("user-agent") || "");
  const counted = !preview && (await visitLink(code).catch(() => false));
  const location = counted ? "/registro?ig=" + encodeURIComponent(code) : "/registro";
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
