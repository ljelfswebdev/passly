import { securityAlert } from "./security-alerts.js";
import {
  RequestError,
  assertTrustedMutation,
  readLimitedJson,
  clientAddress,
  opaqueKey,
} from "./request-security.js";
import { rateLimit, rateLimitResponse } from "./rate-limit.js";
import { session, sign } from "./auth.js";
import { requireRecent, securityEvent } from "./session-security.js";

export function json(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", ...headers },
  });
}

const authenticationLimits = new Map([
  ["login", 10],
  ["register", 5],
  ["forgot", 4],
  ["resend", 4],
  ["reauth", 6],
  ["password", 8],
  ["delete", 5],
  ["reset", 6],
  ["verify", 6],
]);
const staffGroups = new Set(["admin", "cover", "marketing"]);
const tracked = new Set(["reauth", "logout-all", "revoke", "password", "delete"]);
const auditActions = new Set([
  "submission",
  "prices",
  "payments",
  "site",
  "blog",
  "preview",
  "commit",
  "resolve",
  "tier",
  "role",
  "workflow",
  "backup",
  "export",
  "toggle",
  "publish",
  "undo",
  "review",
  "remove",
  "archive",
  "restore",
  "rotate",
  "revoke",
  "revoke-all",
  "lock",
  "unlock",
  "change",
  "checkout",
  "portal",
  "manage",
  ...tracked,
]);

async function limited(scope, identity, limit, windowMs = 60000) {
  const result = await rateLimit({ key: opaqueKey(scope, identity), limit, windowMs });
  if (result.allowed) return null;
  console.warn(JSON.stringify({ event: "request_throttled", scope }));
  if (["account.login", "account.reauth", "class.join", "export"].includes(scope)) {
    await securityEvent("limit." + scope, null, 429);
    await securityAlert(scope);
  }
  return rateLimitResponse(result);
}

async function additionalLimit(group, params, body, user, ip) {
  const action = params.action;
  if (group === "auth" && authenticationLimits.has(action)) {
    const source = await limited("address." + action, ip, action === "login" ? 40 : 20);
    if (source) return source;
    let key = user?._id;
    if (["login", "register", "forgot"].includes(action)) {
      if (typeof body.email !== "string") throw new RequestError("Comprueba tu correo.");
      key = body.email.trim().toLowerCase();
    }
    if (action === "verify" || action === "reset") key = body.token;
    if (typeof key === "string")
      return limited(
        "account." + action,
        sign("limit:" + key),
        authenticationLimits.get(action),
        900000,
      );
  }
  if (group === "class-entry" && body.action === "join") {
    const identity = sign(
      params.code +
        ":" +
        String(body.name || "")
          .normalize("NFC")
          .trim()
          .toLowerCase()
          .replace(/ +/g, " ")
          .replace(/\.$/, ""),
    );
    return limited("class.join", identity, 8, 600000);
  }
  if (group === "start" && user) return limited("practice", user._id, 100, 3600000);
  return null;
}

export function endpoint(
  fn,
  { size = 16384, limit = 120, group = "general", anonymous = false } = {},
) {
  return async (request, context) => {
    let audit;
    let user;
    let target;
    try {
      const read = request.method === "GET";
      const ip = clientAddress(request);
      if (!read) {
        assertTrustedMutation(request);
        if (!request.headers.get("origin")) throw new RequestError("Origen no verificado.", 403);
        const blocked = await limited(group, ip, limit);
        if (blocked) return blocked;
      }
      const params = (await context.params) ?? {};
      const who = anonymous ? {} : await session();
      user = who.user;
      const action = params?.action;
      const exporting =
        read &&
        (["backup", "export"].includes(action) ||
          group === "class-export" ||
          (group === "progress" && new URL(request.url).searchParams.has("export")));
      if (exporting) {
        const blocked = await limited("export", user?._id || ip, 12, 600000);
        if (blocked) return blocked;
        audit = group + "." + (action === "backup" ? "backup" : "export");
      }
      if (staffGroups.has(group)) {
        if (!read) audit = group + (auditActions.has(action) ? "." + action : "");
        if (!user || user.role === "student") throw new RequestError("Acceso restringido.", 403);
        if (exporting || (!read && action !== "preview")) requireRecent(user, who.authenticatedAt);
      }
      const maxSize =
        group === "admin" && !["preview", "commit", "site", "blog"].includes(action) ? 16384 : size;
      const body = read ? {} : await readLimitedJson(request, maxSize);
      if (!read) {
        const blocked = await additionalLimit(group, params, body, user, ip);
        if (blocked) return blocked;
        if (group === "auth" && tracked.has(action)) audit = "auth." + action;
        if (["classes", "billing"].includes(group) && auditActions.has(action))
          audit = group + "." + action;
        if (
          ["admin.workflow", "admin.blog", "classes.manage", "marketing"].includes(audit) &&
          auditActions.has(body.action)
        )
          audit += "." + body.action;
        target = body.id || body.student || body.room;
      }
      const value = await fn({ ...who, params, body, request });
      if (audit) await securityEvent(audit, user, 200, target);
      return value instanceof Response ? value : json(value);
    } catch (error) {
      if (audit)
        await securityEvent(
          audit,
          user,
          error instanceof RequestError ? error.status : 503,
          target,
        );
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error("Passly", error.name, String(error.code || "").slice(0, 20));
      return json(
        { error: "Servicio no disponible. Comprueba la conexión y vuelve a intentarlo." },
        503,
      );
    }
  };
}
