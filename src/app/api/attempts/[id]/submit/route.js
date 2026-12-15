import { endpoint } from "@/lib/api";
import { submit } from "@/lib/learning/attempts";
export const POST = endpoint(async ({ body, owner, user, params }) => ({
  id: (await submit(params.id, owner, user, body.v))._id,
}));
