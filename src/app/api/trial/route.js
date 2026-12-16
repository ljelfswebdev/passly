import { endpoint } from "@/lib/api";
import { enterTrial } from "@/lib/trial";
import { safeNext } from "@/lib/learning/constants";

export const POST = endpoint(
  async ({ body }) => {
    await enterTrial(body);
    return { next: safeNext(body.next, "/") };
  },
  { anonymous: true, group: "trial", limit: 10, size: 2048 },
);
