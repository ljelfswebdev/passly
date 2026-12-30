import { hosted, netlifyContext, productionDeployment } from "./deployment.js";
import { registration } from "./marketing/attribution.js";
import { siteDocument } from "./admin/site.js";
import { cleanMemberships, studentName, assertNoClassRecords } from "./classroom/identity.js";
import { accountMailReady, mail, mailReady, testMailRecipient } from "./mail.js";
import { getAdminPath } from "./admin-path.js";
import { cookies } from "next/headers.js";
import { cache } from "react";
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { hashPassword, matchesPassword } from "./passwords.js";
import {
  devices,
  liveSession,
  refreshStaff,
  revokeDevice,
  securityEvent,
} from "./session-security.js";
import { store, update } from "./db.js";
import { RequestError } from "./request-error.js";
import { history } from "./learning/attempts.js";
import { readPublished } from "./admin/catalogue.js";
import { preferences, safeNext } from "./learning/constants.js";
import { publicPrice } from "./billing/prices.js";
import { paymentSettings } from "./billing/settings.js";
import { hasBillingActivity, teacherAccount } from "./billing/access.js";

export { hashPassword };

export const demo = process.env.NODE_ENV === "development" && process.env.POLITEST_DEMO === "1";
export const siteUrl = () =>
  new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").origin;
const options = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: hosted() || siteUrl().startsWith("https:"),
  maxAge: 2592000,
};
const cookieName = "politest_session",
  guestName = "politest_guest";
const token = () => randomBytes(32).toString("hex");
export function sign(s) {
  if ((process.env.AUTH_SECRET || "").length < 32) throw Error("AUTH_SECRET missing");
  return createHmac("sha256", process.env.AUTH_SECRET).update(s).digest("hex");
}
function guestId(s) {
  return s ? "guest:" + sign("guest-" + s) : null;
}
// Only new accounts on the explicitly configured test site can use a
// password before verification. Never infer permission from a mail outage.
export function testRegistrationOpen(env = process.env) {
  const origin = env.PASSLY_TEST_REGISTRATION_ORIGIN;
  return (
    !netlifyContext(env) &&
    env.VERCEL_ENV === "production" &&
    !!origin &&
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin) &&
    env.NEXT_PUBLIC_SITE_URL === origin &&
    !!testMailRecipient(env)
  );
}

export function canUseAccount(user, env = process.env) {
  return (
    !productionDeployment(env) ||
    !!user.verifiedAt ||
    (user.role === "student" && user.testRegistration === true && testRegistrationOpen(env))
  );
}

export const session = cache(async () => {
  const jar = await cookies();
  const key = jar.get(cookieName)?.value;
  if (key) {
    const s = await store().sessionWithUser(sign(key));
    const u = s?.user;
    if (liveSession(s, u) && canUseAccount(u)) {
      await refreshStaff(s);
      return { user: u, owner: u._id, device: s.device, authenticatedAt: s.created };
    }
  }
  return { user: null, owner: guestId(jar.get(guestName)?.value) };
});
export const publicCatalogue = cache(async () => {
  const [data, payments, price] = await Promise.all([
    readPublished(),
    paymentSettings(),
    publicPrice(),
  ]);
  const salesOpen = payments.enabled && payments.ready;
  const { settings } = data;
  const { pricing } = settings;
  return {
    ...data,
    price,
    salesOpen,
    settings: {
      ...settings,
      pricing: {
        ...pricing,
        comingSoon: salesOpen ? null : pricing.comingSoon,
        intro: salesOpen ? pricing.intro : pricing.openIntro || pricing.intro,
        freeTitle: salesOpen ? pricing.freeTitle : pricing.openTitle || pricing.freeTitle,
      },
      homepage: {
        ...settings.homepage,
        plansTitle: salesOpen ? settings.homepage.plansTitle : pricing.openHeading || pricing.title,
      },
    },
  };
});
export const studyHistory = cache(async () => history((await session()).owner));
export async function ensureOwner() {
  const { owner } = await session();
  if (owner) return owner;
  const key = token();
  (await cookies()).set(guestName, key, options);
  return guestId(key);
}
export async function login(user, claim) {
  const jar = await cookies();
  const key = token();
  const from = guestId(jar.get(guestName)?.value);
  if (from && claim) {
    const diagnostic = (await history(from)).find((a) => a.mode === "diagnostic");
    await store().claim(from, user._id);
    if (diagnostic)
      await update("users", user._id, (u) => ({
        ...u,
        route: diagnostic.route,
        examDate: diagnostic.examDate || "",
      }));
  }
  const duration = user.role === "student" ? options.maxAge : 28800;
  await store().save("sessions", {
    _id: sign(key),
    device: randomUUID(),
    created: Date.now(),
    lastActive: Date.now(),
    owner: user._id,
    version: user.version,
    expireAt: new Date(Date.now() + duration * 1000),
  });
  const previous = jar.get(cookieName)?.value;
  if (previous) await store().remove("sessions", { _id: sign(previous) });
  jar.set(cookieName, key, { ...options, maxAge: duration });
  jar.delete(guestName);
  for (const { name } of jar.getAll()) {
    if (name.startsWith("passly_class_")) jar.delete(name);
  }
}
export async function logout() {
  const jar = await cookies(),
    key = jar.get(cookieName)?.value;
  if (key) await store().remove("sessions", { _id: sign(key) });
  jar.delete(cookieName);
  jar.delete(guestName);
  for (const { name } of jar.getAll()) {
    if (name.startsWith("passly_class_")) jar.delete(name);
  }
}
export function requireUser(user) {
  if (!user) throw new RequestError("Inicia sesión para continuar.", 401);
  return user;
}
export function validEmail(input) {
  const email = typeof input === "string" ? input.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
    throw new RequestError("Comprueba tu correo.");
  return email;
}
export async function createUser(input, admin = false, acceptance = null) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 65) throw new RequestError("Escribe tu nombre.");
  const email = validEmail(input.email);
  const password = await hashPassword(input.password);
  const verifiedAt = admin ? Date.now() : null;
  const u = {
    _id: randomUUID(),
    name,
    email,
    password,
    verifiedAt,
    active: true,
    version: 1,
    role: admin ? "admin" : "student",
    ...(acceptance ? { acceptance } : {}),
    ...(!admin && testRegistrationOpen() ? { testRegistration: true } : {}),
    ...(!admin && input.teacher === true ? { accountType: "teacher" } : {}),
    route: "unknown",
    zone: "Europe/Madrid",
    preference: "es",
    goal: 4,
    bookmarks: [],
    created: Date.now(),
  };
  try {
    return await store().save("users", u);
  } catch (e) {
    if (e.status === 409)
      throw new RequestError(
        "No ha sido posible crear la cuenta. Prueba a recuperar tu contraseña.",
        409,
      );
    throw e;
  }
}
async function sendLink(user, kind, next = "") {
  // Local QA accounts have no deliverable mailbox. They stay unverified.
  if (
    !accountMailReady(user.email) ||
    (process.env.NODE_ENV === "development" && user.email.endsWith("@example.test"))
  )
    return false;
  const key = token(),
    path = kind === "reset" ? "restablecer" : "verificar";
  const signed = sign(key);
  const saved = await update("users", user._id, (u) => {
    if (!u.active || u.version !== user.version || u.email !== user.email) return null;
    return { ...u, [kind]: { key: signed, expires: Date.now() + 1800000, next } };
  });
  if (saved[kind]?.key !== signed) return false;
  return mail(
    user.email,
    kind === "reset" ? "Restablece tu contraseña" : "Verifica tu correo",
    "Este enlace dura 30 minutos y solo se puede usar una vez.\n" +
      siteUrl() +
      "/" +
      path +
      "?token=" +
      key,
  );
}
export function constantMatch(a, b) {
  return (
    typeof a === "string" &&
    typeof b === "string" &&
    b.length >= 12 &&
    timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)))
  );
}
// Change both credentials and the session version in the same versioned write.
async function replacePassword(user, password, viaEmail = false) {
  const next = { ...user, password: await hashPassword(password), version: user.version + 1 };
  delete next.reset;
  if (viaEmail) {
    next.verifiedAt ||= Date.now();
    delete next.verify;
    delete next.testRegistration;
  }
  const saved = await store().save("users", next, user.v);
  if (accountMailReady(saved.email) && !saved.email.endsWith("@example.test"))
    await mail(
      saved.email,
      "Cambio de contraseña",
      "Se ha cambiado tu contraseña de Passly. Si no has sido tú, recupera el acceso en " +
        siteUrl() +
        "/recuperar y contacta con soporte.",
    ).catch(() => console.warn("Passly · security_mail_failed"));
  return saved;
}
function confirmPassword(input) {
  if (typeof input.password !== "string" || input.password !== input.confirmPassword)
    throw new RequestError("Las contraseñas nuevas no coinciden.");
}
export async function authenticate(action, input, current, schedule = async (work) => work()) {
  const db = store(),
    next = safeNext(input.next);
  if (action === "logout") {
    await logout();
    return { next: "/" };
  }
  if (action === "register") {
    if (input.eligible !== "yes" || input.terms !== "yes") {
      throw new RequestError("Confirma los requisitos de edad y las condiciones de uso.", 422);
    }
    confirmPassword(input);
    const site = await siteDocument();
    const teacher = next === "/profesores";
    const activation = productionDeployment() && !testRegistrationOpen();
    if (activation && !accountMailReady(validEmail(input.email))) {
      const notice = site.fields.account.register.testMailNotice;
      if (testMailRecipient() && notice) throw new RequestError(notice, 403);
      throw new RequestError("Correo no disponible.", 503);
    }
    const response = {
      message:
        "Revisa tu correo para verificar la cuenta. Si ya te registraste, inicia sesión o recupera la contraseña.",
    };
    const u = await createUser(
      {
        ...input,
        name: /^\/clase\/\d{8}$/.test(next) ? studentName(input.name) : input.name,
        teacher,
      },
      false,
      {
        at: Date.now(),
        siteVersion: site.v,
        account: teacher ? "teacher" : "student",
        terms: site.fields.condiciones.title,
      },
    ).catch((error) => {
      if (activation && error.status === 409) return null;
      throw error;
    });
    if (!u) return response;
    if (activation) {
      // Report sandbox delivery failures immediately during owner testing.
      if (testMailRecipient()) {
        await sendLink(u, "verify", next);
      } else {
        await schedule(() =>
          sendLink(u, "verify", next).catch(() =>
            console.warn("Passly · verification_delivery_failed"),
          ),
        );
      }
      if (input.instagram) {
        await schedule(() => registration(input.instagram, u._id).catch(() => undefined));
      }
      return response;
    }
    await login(u, input.claim === "yes");
    if (input.instagram) await registration(input.instagram, u._id).catch(() => undefined);
    if (!u.testRegistration) await sendLink(u, "verify").catch(() => false);
    return { next };
  }
  if (["login", "forgot"].includes(action)) {
    const [u] = await db.list(
      "users",
      { email: validEmail(input.email), active: true },
      "created",
      1,
    );
    if (action === "forgot") {
      if (!mailReady() && !testMailRecipient())
        throw new RequestError("La recuperación por correo aún no está activa.", 503);
      // Keep the public reply identical. Never log the address, password or link.
      if (u && accountMailReady(u.email))
        await schedule(() =>
          sendLink(u, "reset").catch(() => {
            console.warn("Passly · password_reset_delivery_failed");
          }),
        );
      return {
        message:
          "Si tu cuenta existe y el correo está activo, recibirás un enlace de recuperación.",
      };
    }
    if (!(await matchesPassword(input.password, u?.password)) || !u) {
      await securityEvent(u && u.role !== "student" ? "auth.staff" : "auth.login", u, 401);
      throw new RequestError("El correo o la contraseña no son correctos.", 401);
    }
    if (!canUseAccount(u)) {
      // Once the test ends, the mailbox owner must set a fresh password.
      // Reset also revokes every session issued before email ownership was proven.
      const kind = u.testRegistration ? "reset" : "verify";
      await schedule(() => sendLink(u, kind, next).catch(() => false));
      throw new RequestError(
        "Verifica tu correo para iniciar sesión. Revisa tu bandeja de entrada.",
        403,
      );
    }
    if (input.staff && u.role === "student") {
      await securityEvent("auth.staff", u, 403);
      throw new RequestError("Esta cuenta no tiene acceso al panel.", 403);
    }
    await login(u, u.role === "student" && input.claim === "yes");
    await securityEvent(u.role === "student" ? "auth.login" : "auth.staff", u, 200);
    if (u.role !== "student" && mailReady() && !u.email.endsWith("@example.test"))
      await schedule(() =>
        mail(
          u.email,
          "Inicio de sesión del equipo",
          "Se ha iniciado sesión en Passly. Si no has sido tú, cambia tu contraseña y cierra todas las sesiones.",
        ).catch(() => console.warn("Passly · security_mail_failed")),
      );
    return { next: teacherAccount(u) && next === "/mi-cuenta" ? "/profesores" : next };
  }
  if (["verify", "reset"].includes(action)) {
    if (typeof input.token !== "string" || !input.token) throw new RequestError("Falta el enlace.");
    const [u] = await db.list(
      "users",
      { [action + ".key"]: sign(input.token), active: true },
      "created",
      1,
    );
    if (!u || !(u[action]?.expires > Date.now()))
      throw new RequestError("El enlace ha caducado o ya se usó.");
    if (action === "reset") {
      // Previously issued reset forms only sent the password and token.
      if (input.confirmPassword !== undefined) confirmPassword(input);
      await replacePassword(u, input.password, true);
      await securityEvent("auth.reset", u, 200);
      const path = u.role === "student" ? "/login" : "/" + getAdminPath() + "/login";
      return { next: path + "?restablecida=1" };
    }
    const destination = safeNext(u.verify.next);
    delete u.verify;
    delete u.testRegistration;
    await db.save("users", { ...u, verifiedAt: Date.now() }, u.v);
    return {
      next: current?._id === u._id ? destination : "/login?next=" + encodeURIComponent(destination),
    };
  }
  const user = requireUser(current);
  if (action === "sessions") return { devices: await devices(user, (await session()).device) };
  if (action === "revoke") {
    if (input.device === (await session()).device) {
      await logout();
      return { next: "/" };
    }
    await revokeDevice(user, input.device);
    return { ok: true };
  }
  if (action === "logout-all") {
    await update("users", user._id, (row) => ({ ...row, version: row.version + 1 }));
    await logout();
    return { next: "/" };
  }
  if (action === "reauth") {
    if (!(await matchesPassword(input.password, user.password)))
      throw new RequestError("La contraseña actual es incorrecta.", 403);
    await login(user, false);
    return { ok: true };
  }
  if (action === "study-plan") {
    const { route, examDate = "" } = input;
    const studyMinutes = Number(input.studyMinutes);
    const { profiles } = await publicCatalogue();
    if (
      (route !== "unknown" && !profiles.some((p) => p.id === route)) ||
      ![5, 15, 30].includes(studyMinutes) ||
      typeof examDate !== "string" ||
      (examDate &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(examDate) ||
          !Number.isFinite(Date.parse(examDate)) ||
          new Date(examDate).toISOString().slice(0, 10) !== examDate))
    ) {
      throw new RequestError("Revisa los datos del perfil.");
    }
    await update("users", user._id, (row) => ({
      ...row,
      route,
      examDate,
      studyMinutes,
      planConfigured: true,
    }));
    return { ok: true };
  }
  if (action === "password") {
    const { currentPassword, password } = input;
    if (
      typeof currentPassword !== "string" ||
      !currentPassword ||
      !(await matchesPassword(currentPassword, user.password))
    )
      throw new RequestError("La contraseña actual es incorrecta.", 403);
    confirmPassword(input);
    if (password === currentPassword)
      throw new RequestError("Elige una contraseña distinta de la actual.");
    const saved = await replacePassword(user, password);
    // Only this browser gets a fresh session. Leave guest attempts and billing untouched.
    await login(saved, false);
    return { message: "Contraseña actualizada. Se han cerrado las demás sesiones." };
  }
  if (action === "resend") {
    if (user.verifiedAt) throw new RequestError("Correo ya verificado.", 409);
    if (!(await sendLink(user, "verify")))
      throw new RequestError("El envío de correo aún no está disponible.");
    return { message: "Revisa tu bandeja de entrada." };
  }
  if (action === "profile") {
    const { route, examDate, preference, zone, goal } = input;
    const studySkill = input.studySkill ?? user.studySkill ?? "";
    const studyMinutes = Number(input.studyMinutes ?? user.studyMinutes ?? 15);
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const { profiles } = await publicCatalogue();
    if (
      !name ||
      name.length > 65 ||
      !["unknown", ...profiles.map((p) => p.id)].includes(route) ||
      !Object.hasOwn(preferences, preference) ||
      !["Europe/Madrid", "Atlantic/Canary"].includes(zone) ||
      !["", "listening", "reading", "writing", "speaking", "use-of-english", "vocabulary"].includes(
        studySkill,
      ) ||
      ![5, 15, 30].includes(studyMinutes) ||
      !Number.isInteger(+goal) ||
      +goal < 1 ||
      +goal > 7 ||
      (examDate && (!/^\d{4}-\d\d-\d\d$/.test(examDate) || isNaN(Date.parse(examDate))))
    )
      throw new RequestError("Revisa los datos del perfil.");
    await db.save(
      "users",
      { ...user, name, route, examDate, preference, zone, goal: +goal, studyMinutes, studySkill },
      user.v,
    );
    return { message: "Perfil actualizado." };
  }
  if (action === "bookmark") {
    const { lessons } = await publicCatalogue();
    if (!lessons.some((t) => t.id === input.id)) throw new RequestError("Tema desconocido.");
    const u = await update("users", user._id, (u) => ({
      ...u,
      bookmarks: u.bookmarks.includes(input.id)
        ? u.bookmarks.filter((id) => id !== input.id)
        : [...u.bookmarks, input.id],
    }));
    return { saved: u.bookmarks.includes(input.id) };
  }
  if (action === "delete") {
    if (user.role !== "student" || hasBillingActivity(user))
      throw new RequestError(
        "Cierra la suscripción y espera a que termine el acceso o contacta con el equipo.",
      );
    if (!(await matchesPassword(input.password, user.password)))
      throw new RequestError("Contraseña incorrecta.");
    await assertNoClassRecords(user._id);
    await db.save("users", { ...user, active: false, version: user.version + 1 }, user.v);
    await cleanMemberships(user._id);
    for (const name of ["sessions", "attempts", "reports"])
      await db.remove(name, { owner: user._id });
    await db.remove("users", { _id: user._id });
    await logout();
    return { next: "/" };
  }
  throw new RequestError("Acción desconocida.", 404);
}
