import { endpoint } from "@/lib/api";
import { after } from "next/server";
import { command, runDaily } from "@/lib/marketing/service";

export const maxDuration = 200;
export const POST = endpoint(
  async ({ user, body }) => {
    const result = await command(user, body);
    if (body.action === "toggle" && body.enabled === true) {
      after(async () => {
        await runDaily();
      });
    }
    return result;
  },
  {
    group: "marketing",
    limit: 30,
    size: 64000,
  },
);
