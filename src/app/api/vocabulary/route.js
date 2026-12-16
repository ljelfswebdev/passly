import { endpoint } from "@/lib/api";
import { readPublished, revision } from "@/lib/admin/catalogue";
import { permitted } from "@/lib/billing/access";
import { update } from "@/lib/db";
import { RequestError } from "@/lib/request-error";
export const POST = endpoint(
  async ({ body, user }) => {
    if (!user) throw new RequestError("Inicia sesión.", 401);
    const { papers } = await readPublished();
    const source = papers.find((p) => p.id === body.source && p.training === "vocabulary");
    if (!source || !permitted(source, user)) throw new RequestError("Tema no disponible.", 404);
    const pack = await revision(source.hash);
    if (!pack.questions.some((q) => q.id === body.id && q.card))
      throw new RequestError("Tarjeta no disponible.", 404);
    const result = await update("users", user._id, (row) => {
      const words = row.words || [];
      return {
        ...row,
        words: words.includes(body.id) ? words.filter((id) => id !== body.id) : [...words, body.id],
      };
    });
    return { words: result.words };
  },
  { group: "vocabulary", size: 1024 },
);
