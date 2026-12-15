import { restoreContent } from "../src/lib/admin/backup.js";
import { readFileSync } from "node:fs";
import { cloudReady } from "../src/lib/admin/media.js";
import { mailProvider } from "../src/lib/mail.js";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { databaseName, dbConnect, store } from "../src/lib/db.js";
import { catalogue, published } from "../src/lib/admin/catalogue.js";
import { createUser } from "../src/lib/auth.js";
import { billingReady } from "../src/lib/billing/stripe.js";
import { getAdminPath } from "../src/lib/admin-path.js";

dotenv.config({ path: [".env.local", ".env"], quiet: true });
const operation = process.argv[2],
  e = process.env;
async function run() {
  console.log("Passly · " + databaseName());
  getAdminPath();
  console.log(
    "Configuración local · Correo · " +
      (mailProvider() || "sin configurar") +
      " · Cloudinary · " +
      (cloudReady() ? "configurado" : "sin configurar"),
  );
  if (operation === "launch") {
    const blockers = [];
    if (!billingReady()) blockers.push("Facturación, correo y portal");
    if (!(e.SUPPORT_EMAIL || e.CONTACT_RECIPIENT_EMAIL) || !e.CRON_SECRET)
      blockers.push("Soporte o tarea programada");
    if (!e.NEXT_PUBLIC_SITE_URL?.startsWith("https://")) blockers.push("Dominio HTTPS");
    if (!e.AUTH_SECRET || e.AUTH_SECRET.length < 32) blockers.push("Secreto de sesión");
    const { lessons, papers } = await published(await catalogue());
    console.log(
      "Catálogo publicado",
      lessons.length,
      "temas",
      papers.length,
      "simulacros por componente",
    );
    blockers.push(
      "Verificar el banco editorial y producir los exámenes completos con audio",
      "Revisión legal y fiscal antes de activar cobros",
    );
    if (blockers.length) {
      console.error("Pendiente · " + blockers.join(" · "));
      process.exitCode = 1;
    }
    return;
  }
  if (!["restore", "admin", "check"].includes(operation)) throw Error("Comando inválido.");
  if (
    operation !== "check" &&
    (e.NODE_ENV === "production" || e.POLITEST_LIVE === "yes" || e.VERCEL_ENV === "production")
  )
    throw Error("Usa un entorno de preparación para el arranque inicial.");
  if (operation === "check") {
    const c = await mongoose
      .createConnection(e.MONGODB_URI, { dbName: databaseName(), serverSelectionTimeoutMS: 6000 })
      .asPromise();
    try {
      await c.db.command({ ping: 1 });
      console.log("Conexión verificada. No se han escrito datos.");
      const doc = await c.db.collection("catalogues").findOne({ _id: "main" });
      const count = await c.db.collection("revisions").countDocuments();
      console.log(
        "Catálogo en MongoDB · " +
          Object.keys(doc?.items || {}).length +
          " registros · " +
          count +
          " revisiones",
      );
      if (!doc || !count)
        console.log(
          "No hay catálogo completo. Restaura una copia de contenido desde el panel de origen.",
        );
    } finally {
      await c.close();
    }
    return;
  }
  await dbConnect();
  if (operation === "restore") {
    const path = process.argv[3];
    if (!path) throw Error("npm run db:restore -- /ruta/Passly-Catalogue.json");
    console.log(
      await restoreContent(JSON.parse(readFileSync(path, "utf8"))),
      "registros restaurados",
    );
  }
  if (operation === "admin") {
    if (!e.SEED_ADMIN_NAME || !e.SEED_ADMIN_EMAIL || !e.SEED_ADMIN_PASSWORD)
      throw Error("Configura SEED_ADMIN_NAME, SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD.");
    if ((await store().list("users", { role: "admin" }, "created", 1)).length)
      throw Error("Ya existe un administrador.");
    await createUser(
      { name: e.SEED_ADMIN_NAME, email: e.SEED_ADMIN_EMAIL, password: e.SEED_ADMIN_PASSWORD },
      true,
    );
    console.log("Administración lista. Elimina las variables SEED_ADMIN_ del entorno.");
  }
}
try {
  await run();
} catch (err) {
  const dbIssue = err.code || /mongo|uri|password|hostname/i.test(err.name + " " + err.message);
  console.error(dbIssue ? "MongoDB no disponible · " + (err.code || err.name) : err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
