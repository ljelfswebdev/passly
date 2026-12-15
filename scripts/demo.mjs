process.env.POLITEST_DISABLE_EXTERNAL = "1";
// Explicit, disposable workspace. Never use the application's database, SMTP or Stripe.
import next from "next";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { testStore } from "../tests/adapter.js";
// A second dev server can exhaust native watcher slots on macOS.
if (process.platform === "darwin") process.env.WATCHPACK_POLLING ??= "2000";
const key = () => randomBytes(18).toString("hex");
const host = "127.0.0.1",
  port = 3011,
  origin = "http://" + host + ":" + port;
const password = key();
Object.assign(process.env, {
  NODE_ENV: "development",
  POLITEST_DEMO: "1",
  MONGODB_URI: "",
  AUTH_SECRET: key(),
  NEXT_PUBLIC_SITE_URL: origin,
  ADMIN_PATH: "admin",
  STRIPE_SECRET_KEY: "",
  SMTP_URL: "",
  SMTP_FROM: "",
  FORM_NOTIFICATION_EMAIL: "forms@example.test",
  CONTACT_RECIPIENT_EMAIL: "",
  SUPPORT_EMAIL: "",
  SITE_ACCESS_REQUIRED: "0",
  SITE_ACCESS_SHA256: "",
});
globalThis.__politestTestAdapter = testStore({ posts: true });
const app = next({
  dev: true,
  dir: process.cwd(),
  // Use the same loopback name as Next uses for internal admin rewrites.
  hostname: "localhost",
  port,
  webpack: true,
  turbopack: false,
});
await app.prepare();
// The auth module imports next/headers, which needs Next's request context.
const { createUser } = await import("../src/lib/auth.js");
await createUser({ name: "Equipo local", email: "equipo@example.test", password }, true);
const handle = app.getRequestHandler();
createServer((req, res) => {
  if (req.headers.host !== host + ":" + port && req.headers.host !== "localhost:" + port) {
    res.writeHead(403);
    res.end();
    return;
  }
  return handle(req, res);
}).listen(port, host, () => {
  console.log("Politest · sólo datos de prueba · " + origin);
  console.log("Panel local temporal · " + origin + "/admin");
  console.log("equipo@example.test\nContraseña temporal · " + password);
});
