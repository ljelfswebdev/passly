import { endpoint } from "@/lib/api";
import { logout } from "@/lib/auth";

// A classroom can share one IP. A full sign-in allowance must never strand a session.
export const POST = endpoint(
  async () => {
    await logout();
    return { next: "/" };
  },
  { group: "sign-out", anonymous: true, limit: 180, size: 1024 },
);
