import { productionDeployment } from "./deployment.js";
import crypto from "node:crypto";

export const JSON_LIMITS = Object.freeze({
  login: 4 * 1024,
  submission: 128 * 1024,
  admin: 1024 * 1024,
});

import { RequestError } from "./request-error.js";
export { RequestError };
export async function readLimitedText(request, maxBytes) {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new RequestError("La solicitud supera el límite de tamaño.", 413);
  }
  let raw = "";
  try {
    if (!request.body) throw new Error("Falta el contenido de la solicitud");
    const reader = request.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    let received = 0;
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      received += chunk.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        throw new RequestError("La solicitud supera el límite de tamaño.", 413);
      }
      raw += decoder.decode(chunk, { stream: true });
    }
    raw += decoder.decode();
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("El formato JSON no es válido.", 400);
  }
  return raw;
}

export async function readLimitedJson(request, maxBytes = JSON_LIMITS.admin) {
  const contentType = request.headers.get("content-type") || "";
  if (!/^application\/(?:[\w.+-]*\+)?json(?:\s*;|$)/i.test(contentType)) {
    throw new RequestError("Envía la solicitud en formato JSON.", 415);
  }
  const raw = await readLimitedText(request, maxBytes);
  let value;
  try {
    value = JSON.parse(raw, (key, item) => {
      if (key.startsWith("$") || ["__proto__", "constructor", "prototype"].includes(key))
        throw new Error("Invalid key");
      return item;
    });
  } catch {
    throw new RequestError("El formato JSON no es válido.", 400);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RequestError("Se requiere un objeto JSON", 400);
  }
  return value;
}

export function assertTrustedMutation(request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") throw new RequestError("Solicitud entre sitios bloqueada", 403);

  const origin = request.headers.get("origin");
  if (!origin) return;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  if (!host) throw new RequestError("No se ha podido verificar el origen de la solicitud.", 403);
  const forwardedProtocol = request.headers.get("x-forwarded-proto");
  const expectedProtocol = forwardedProtocol || new URL(request.url).protocol.replace(":", "");
  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new RequestError("El origen de la solicitud no es válido.", 403);
  }
  if (
    productionDeployment() &&
    originUrl.origin !== new URL(process.env.NEXT_PUBLIC_SITE_URL).origin
  )
    throw new RequestError("Solicitud de otro origen bloqueada.", 403);
  if (originUrl.host !== host || originUrl.protocol !== `${expectedProtocol}:`) {
    throw new RequestError("Solicitud de otro origen bloqueada.", 403);
  }
}

export function clientAddress(request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0] ||
    request.headers.get("x-real-ip") ||
    "unknown"
  )
    .trim()
    .slice(0, 128);
}

export function opaqueKey(...parts) {
  return crypto.createHash("sha256").update(parts.join("\u0000")).digest("hex");
}

export function errorResponse(error, fallback = "No se ha podido completar la solicitud.") {
  const status = error instanceof RequestError ? error.status : 500;
  return Response.json({ error: status < 500 ? error.message : fallback }, { status });
}
