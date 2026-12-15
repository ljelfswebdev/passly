import {
  RequestError,
  assertTrustedMutation,
  readLimitedJson,
  clientAddress,
  opaqueKey,
} from "./request-security.js";
import { rateLimit, rateLimitResponse } from "./rate-limit.js";
import { session } from "./auth.js";
export function json(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", ...headers },
  });
}
export function endpoint(
  fn,
  { size = 16384, limit = 120, group = "general", anonymous = false } = {},
) {
  return async (request, context) => {
    try {
      const read = request.method === "GET";
      if (!read) {
        assertTrustedMutation(request);
        if (!request.headers.get("origin")) throw new RequestError("Origen no verificado.", 403);
        const rate = await rateLimit({
          key: opaqueKey(group, clientAddress(request)),
          limit,
          windowMs: 60000,
        });
        if (!rate.allowed) return rateLimitResponse(rate);
      }
      const body = read ? {} : await readLimitedJson(request, size);
      const params = await context.params;
      const who = anonymous ? {} : await session();
      const value = await fn({ ...who, params, body, request });
      return value instanceof Response ? value : json(value);
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error("Passly", error.name, String(error.code || "").slice(0, 20));
      return json(
        { error: "Servicio no disponible. Comprueba la conexión y vuelve a intentarlo." },
        503,
      );
    }
  };
}
