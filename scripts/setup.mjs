import { trialPages } from "../src/lib/launch-content.js";
import { productionDeployment } from "../src/lib/deployment.js";
import { launchSecurity } from "../src/lib/security-config.js";
import { restoreContent } from "../src/lib/admin/backup.js";
import { readFileSync } from "node:fs";
import { cloudReady } from "../src/lib/admin/media.js";
import { mailProvider, mailReady } from "../src/lib/mail.js";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { databaseName, dbConnect, store } from "../src/lib/db.js";
import { programmeParts } from "../src/lib/learning/programme.js";
import { catalogue, published, revision } from "../src/lib/admin/catalogue.js";
import { createUser } from "../src/lib/auth.js";
import { paymentSettings } from "../src/lib/billing/settings.js";
import { mockExams } from "../src/lib/learning/mocks.js";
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
    const blockers = launchSecurity(e);
    if (!e.PASSLY_SECURITY_EMAIL) {
      const admins = await store().list("users", { role: "admin", active: true }, "created", 0, {
        verifiedAt: 1,
      });
      if (!admins.some((admin) => admin.verifiedAt)) blockers.push("Destinatario de seguridad");
    }
    const [{ enabled, ready }, data] = await Promise.all([
      paymentSettings(),
      catalogue().then((doc) => published(doc)),
    ]);
    console.log("Pagos", enabled ? "activados" : "desactivados");
    if (enabled && (!ready || !e.CRON_SECRET)) blockers.push("Revisar cobros y conciliación");
    if (!mailReady()) blockers.push("Remitente de correo de producción");
    if (!(e.FORM_NOTIFICATION_EMAIL || e.CONTACT_RECIPIENT_EMAIL) || !mailProvider())
      blockers.push("Avisos al equipo");
    for (const page of trialPages(data.settings)) {
      blockers.push("Texto de prueba en /" + getAdminPath() + "/paginas/" + page);
    }
    const { lessons, papers, profiles } = data;
    const mocks = mockExams(profiles, papers);
    let recordings = 0;
    const listening = papers.filter((item) => item.hasAudio);
    for (let i = 0; i < listening.length; i += 4) {
      const packs = await Promise.all(listening.slice(i, i + 4).map((item) => revision(item.hash)));
      for (const pack of packs) {
        const tracks = pack.questions.filter((q) => q.audio);
        if (pack.mock) programmeParts(pack);
        const ids = new Set(tracks.map((q) => q.id));
        const missing = pack.questions.some((q) => q.audioFrom && !ids.has(q.audioFrom));
        if (
          !tracks.length ||
          missing ||
          tracks.some((q) => !q.transcript || Buffer.byteLength(q.audio, "base64") < 100)
        ) {
          blockers.push("Revisar las grabaciones de " + pack.id);
        }
        recordings += tracks.length;
      }
    }
    console.log("Audios con transcripción", recordings);
    if (!lessons.length || !papers.length || !profiles.length) blockers.push("Catálogo incompleto");
    for (const profile of profiles) {
      const sets = mocks.filter((m) => m.profile.id === profile.id);
      if (
        !sets.length ||
        sets.some((m) => !m.parts.some((p) => p.hasAudio)) ||
        !lessons.some((l) => l.routes.includes(profile.id)) ||
        sets.flatMap((m) => m.parts).length !==
          papers.filter((p) => p.mock && p.routes.includes(profile.id)).length
      )
        blockers.push("Revisar exámenes, audio o temas de " + profile.level);
    }
    console.log(
      "Catálogo",
      lessons.length,
      "temas",
      papers.length,
      "componentes",
      mocks.length,
      "simulacros completos",
    );
    console.log(
      "Revisión independiente pendiente · responsable, privacidad, permisos escolares y calidad editorial",
    );
    console.log("Esta comprobación técnica no autoriza el lanzamiento público.");
    if (blockers.length) {
      console.error("Pendiente · " + blockers.join(" · "));
      process.exitCode = 1;
    }
    return;
  }
  if (!["restore", "admin", "check"].includes(operation)) throw Error("Comando inválido.");
  if (
    operation !== "check" &&
    (e.NODE_ENV === "production" || e.POLITEST_LIVE === "yes" || productionDeployment(e))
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
