import { constantMatch } from "@/lib/auth";
import { json } from "@/lib/api";
import { runDaily } from "@/lib/marketing/service";

export const maxDuration = 200;
export const dynamic = "force-dynamic";

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    secret.length < 12 ||
    !constantMatch(request.headers.get("authorization"), "Bearer " + secret)
  ) {
    return json({ ok: false }, 403);
  }
  if (request.method !== "GET") return json({ ok: false }, 405);
  const result = await runDaily();
  return json(result, result.state === "attention" ? 503 : 200);
}
