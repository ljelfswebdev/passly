import { siteUrl } from "@/lib/auth";

export const dynamic = "force-dynamic";

export function GET() {
  const origin = siteUrl();
  const expires = new Date(Date.now() + 90 * 86400000);
  // Use the site's published contact form. Never expose a notification inbox.
  const fields = [
    "Contact: " + origin + "/contacto",
    "Expires: " + expires.toISOString(),
    "Preferred-Languages: es, en",
    "Canonical: " + origin + "/.well-known/security.txt",
  ];
  return new Response(fields.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
