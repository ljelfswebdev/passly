import { editTrial } from "@/lib/trial";
import { savePrice } from "@/lib/billing/prices";
import { savePayments } from "@/lib/billing/settings";
import { manageSubmission } from "@/lib/forms";
import { setStudentTier } from "@/lib/admin/students";
import { saveSite, siteDocument } from "@/lib/admin/site";
import { downloadContent } from "@/lib/admin/backup";
import { savePost } from "@/lib/blog/posts";
import { endpoint, json } from "@/lib/api";
import { authorize, catalogue, preview, editorial, revision } from "@/lib/admin/catalogue";
import { store, update } from "@/lib/db";
import { RequestError } from "@/lib/request-error";
import { roles } from "@/lib/admin/definitions";
export const POST = endpoint(
  async ({ user, body, params: { action } }) => {
    if (action === "trial") {
      authorize(user, "settings");
      if (body.operation === "issue" && !(await siteDocument()).fields.account.register.trialTitle)
        throw new RequestError(
          "Configura la pantalla de pruebas antes de activar invitaciones.",
          409,
        );
      return editTrial(user, body);
    }
    if (action === "submission") return manageSubmission(user, body);
    if (action === "prices") return savePrice(user, body);
    if (action === "payments") return savePayments(user, body);
    if (action === "site") return saveSite(user, body);
    if (action === "blog") {
      const post = await savePost(user, body);
      return { id: post._id, version: post.v };
    }
    if (action === "preview" || action === "commit") {
      if (action === "commit" && !body.token) throw new RequestError("Primero revisa los cambios.");
      return preview(
        user,
        body.raw,
        body.mode,
        action === "commit" ? body.token : null,
        body.version,
      );
    }
    if (action === "resolve") {
      authorize(user, "support");
      await update("reports", body.id, (r) => ({ ...r, status: "resolved", resolver: user._id }));
      return { ok: true };
    }
    if (action === "tier") return setStudentTier(user, body);
    if (action === "role") {
      authorize(user, "settings");
      if (!Object.hasOwn(roles, body.role) || body.id === user._id || body.role === "admin")
        throw new RequestError("Rol no permitido.");
      await update("users", body.id, (u) => {
        if (!u.verifiedAt || u.role === "admin")
          throw new RequestError(
            "Se necesita un correo verificado y una cuenta sin permisos de administración.",
          );
        if (u.role === body.role) return u;
        // A grant belongs to the student role. It must not reappear after a staff assignment.
        delete u.tierOverride;
        return { ...u, role: body.role, version: u.version + 1 };
      });
      return { ok: true };
    }
    if (action !== "workflow") throw new RequestError("Operación desconocida.", 404);
    return editorial(user, body);
  },
  { group: "admin", limit: 60, size: 7200000 },
);
export const GET = endpoint(async ({ user, params, request }) => {
  if (params.action === "site") {
    authorize(user, "settings");
    const { fields, v } = await siteDocument();
    return { fields, version: v };
  }
  if (params.action === "backup") return downloadContent(user);
  authorize(user, "edit");
  if (params.action !== "export") throw new RequestError("Operación desconocida.", 404);
  const { items } = await catalogue(),
    id = new URL(request.url).searchParams.get("id");
  let pack;
  if (id) {
    if (!Object.hasOwn(items, id)) throw new RequestError("Elige un tema.");
    pack = await revision(items[id].draft.hash);
  } else
    pack = {
      kind: "grammar-bank",
      schemaVersion: 1,
      lessons: await Promise.all(
        Object.values(items)
          .filter((i) => i.draft.kind === "lesson")
          .map((i) => revision(i.draft.hash)),
      ),
    };
  return json(pack, 200, {
    "Content-Disposition": `attachment; filename="${id || "grammar-bank"}.json"`,
  });
});
