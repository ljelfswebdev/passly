"use client";
import { useLanguage } from "../ui/Language";
import Link from "@/components/SiteLink";
import { useState, useEffect } from "react";
import Sessions from "./Sessions";
import { clearPrivateState, request } from "@/lib/client";
import { preferences } from "@/lib/learning/constants";
import PasswordField from "../ui/PasswordField";
import SelectField from "@/components/ui/SelectField";
import Icon from "../ui/Icon";
export function Form({
  path,
  label,
  children,
  data = {},
  variant = "primary",
  reload = false,
  onSuccess,
}) {
  const { t } = useLanguage();
  const [state, set] = useState({});
  async function submit(e) {
    e.preventDefault();
    if (state.busy) return;
    if (
      ["admin/role", "admin/payments", "auth/delete", "auth/logout-all"].includes(path) &&
      !window.confirm(label + "?")
    )
      return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (path === "auth/register" && values.password !== values.confirmPassword) {
      set({ error: "Las contraseñas nuevas no coinciden." });
      e.currentTarget.elements.namedItem("confirmPassword")?.focus();
      return;
    }
    set({ busy: true });
    try {
      const result = await request(path, { ...values, ...data });
      if (
        (path === "auth/register" && result.next) ||
        ["auth/login", "auth/logout", "auth/logout-all", "auth/delete"].includes(path)
      ) {
        clearPrivateState();
      }
      if (result.next || result.url) {
        const destination = result.next || result.url;
        if (path === "auth/reset" || path === "auth/verify") location.replace(destination);
        else location.assign(destination);
        return;
      }
      if (reload) {
        if (typeof reload === "string") location.hash = reload;
        location.reload();
        return;
      }
      onSuccess?.();
      set({ message: result.message || "Cambios guardados." });
    } catch (err) {
      set({ error: err.message });
    }
  }
  return (
    <form
      method="post"
      className="grid min-w-0 gap-5"
      onSubmit={submit}
      onChange={() => {
        if (state.message || state.error) set({});
      }}
    >
      {children}
      {state.error && (
        <p role="alert" className="font-medium text-error">
          {t(state.error)}
        </p>
      )}
      {state.message && (
        <p role="status" className="text-success">
          {t(state.message)}
        </p>
      )}
      <button
        className={
          "btn " +
          { primary: "btn-primary", gold: "btn-tertiary", outline: "btn-primary-outline" }[variant]
        }
        disabled={state.busy}
        aria-busy={!!state.busy}
      >
        {state.busy ? t("Un momento…") : label}
        {variant === "gold" && <Icon name="arrow" />}
      </button>
    </form>
  );
}
function PasswordInput({ id, name, label, current = false }) {
  const [value, setValue] = useState("");
  return (
    <PasswordField
      id={id}
      name={name}
      label={label}
      required
      value={value}
      minLength={current ? 1 : 15}
      autoComplete={current ? "current-password" : "new-password"}
      onChange={setValue}
    />
  );
}

function NewPasswordFields({ register = false }) {
  const { t } = useLanguage();
  return (
    <>
      <PasswordInput
        id={register ? "password" : "new-password"}
        name="password"
        label={
          register
            ? "Contraseña (mínimo 15 caracteres)"
            : t("Nueva contraseña (mínimo 15 caracteres)")
        }
      />
      <PasswordInput
        id="confirm-password"
        name="confirmPassword"
        label={t("Confirma la nueva contraseña")}
      />
    </>
  );
}

export function ChangePassword({ email }) {
  const { t } = useLanguage();
  const [revision, clear] = useState(0);
  return (
    <div className="panel grid gap-5">
      <div className="grid gap-2">
        <h2 className="h4">{t("Cambiar contraseña")}</h2>
        <p className="body-small text-muted">
          {t("Al cambiarla, se cerrará la sesión en tus otros dispositivos.")}
        </p>
      </div>
      <Form
        path="auth/password"
        label={t("Guardar nueva contraseña")}
        onSuccess={() => clear((v) => v + 1)}
      >
        <div key={revision} className="grid min-w-0 gap-5">
          <input type="hidden" autoComplete="username" value={email} readOnly />
          <PasswordInput
            id="current-password"
            name="currentPassword"
            current
            label={t("Contraseña actual")}
          />
          <div className="grid min-w-0 gap-5 md:grid-cols-2">
            <NewPasswordFields />
          </div>
          <Link className="text-link w-fit" href="/recuperar">
            {t("He olvidado mi contraseña")}
          </Link>
        </div>
      </Form>
      <Sessions />
      <Form path="auth/logout-all" label={t("Cerrar todas las sesiones")} variant="outline" />
    </div>
  );
}

export function Access({
  action,
  next,
  token,
  instagram = undefined,
  staff = false,
  mailReady,
  mailNotice = undefined,
  copy,
  resetDone = false,
}) {
  const { t } = useLanguage();
  const signIn = action === "login",
    register = action === "register";
  const query = next ? "?next=" + encodeURIComponent(next) : "";
  return (
    <div className="panel grid w-full max-w-[510px] gap-6">
      <div className="grid gap-3">
        <h1 className="h2">{staff ? t("Acceso del equipo") : copy.title}</h1>
        <p className="text-muted">
          {staff ? t("Usa tu correo y contraseña de administrador.") : copy.intro}
        </p>
      </div>
      {mailNotice && (
        <p className="rounded-xl bg-tint p-4 text-sm font-semibold" role="note">
          {mailNotice}
        </p>
      )}
      {signIn && resetDone && (
        <p className="rounded-xl bg-tint p-4 font-semibold" role="status">
          {t("Contraseña actualizada. Inicia sesión con tu nueva contraseña.")}
        </p>
      )}
      {action === "forgot" && !mailReady ? (
        <p role="status">
          La recuperación por correo aún no está activa.{" "}
          <Link href="/ayuda" className="text-link">
            Consultar ayuda
          </Link>
        </p>
      ) : (
        <Form
          path={"auth/" + action}
          label={staff ? t("Iniciar sesión") : copy.button}
          data={{ next, token, instagram, staff, teacher: register && next === "/profesores" }}
          variant="gold"
        >
          {register && (
            <label className="field">
              {copy?.nameLabel || "Nombre"}
              <input name="name" required maxLength={65} autoComplete="given-name" />
            </label>
          )}
          {(signIn || register || action === "forgot") && (
            <label className="field">
              {t("Correo electrónico")}
              <input type="email" name="email" required autoComplete="email" />
            </label>
          )}
          {signIn && (
            <PasswordInput id="password" name="password" current label={t("Contraseña")} />
          )}
          {register && <NewPasswordFields register />}
          {copy?.transfer && !staff && (
            <label className="flex items-start gap-3 text-sm">
              <input name="claim" type="checkbox" value="yes" className="mt-1 shrink-0" />
              {copy.transfer}
            </label>
          )}
          {action === "reset" && <NewPasswordFields />}
          {signIn && (
            <Link className="text-link w-fit" href="/recuperar">
              {t("He olvidado mi contraseña")}
            </Link>
          )}
          {register && (
            <div className="grid gap-3 text-sm">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 shrink-0"
                  required
                  name="eligible"
                  value="yes"
                />
                {next === "/profesores" ? copy.teacherEligibility : copy.eligibility}
              </label>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 shrink-0"
                  required
                  name="terms"
                  value="yes"
                />
                {copy.agreement}
              </label>
              <Link href="/condiciones" target="_blank" className="text-link">
                {copy.termsLink || copy.agreement}
              </Link>
              <Link href="/privacidad" target="_blank" className="text-link">
                {copy.privacyLink}
              </Link>
            </div>
          )}
        </Form>
      )}
      {action === "reset" && (
        <Link className="text-link w-fit" href="/recuperar">
          Solicitar otro enlace
        </Link>
      )}
      {!staff && (
        <p className="border-t border-line pt-5 text-center">
          {signIn ? "¿Aún no tienes cuenta? " : "¿Ya tienes cuenta? "}
          <Link className="text-link" href={(signIn ? "/registro" : "/login") + query}>
            {signIn ? "Crear cuenta" : "Iniciar sesión"}
          </Link>
        </p>
      )}
    </div>
  );
}
export function Profile({ deletionWarning, profile, profiles, mailReady }) {
  const [password, set] = useState("");
  return (
    <div className="grid gap-5">
      <div className="panel grid gap-5">
        <h2 className="h4">{profile.email}</h2>
        {!profile.verified &&
          (mailReady ? (
            <Form path="auth/resend" label="Enviar enlace de verificación" variant="outline" />
          ) : (
            <p>Verificación pendiente. El envío de correo aún no está activo.</p>
          ))}
        <Form path="auth/profile" label="Guardar perfil" reload>
          <label className="field">
            Nombre
            <input name="name" required defaultValue={profile.name} />
          </label>
          <SelectField
            name="route"
            label="Certificado"
            choices={{
              unknown: "Aún no lo sé",
              ...Object.fromEntries(profiles.map((r) => [r.id, r.title])),
            }}
            defaultValue={profile.route}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field">
              Fecha del examen de inglés
              <input name="examDate" type="date" defaultValue={profile.examDate || ""} />
            </label>
            <label className="field">
              Objetivo semanal (días)
              <input
                name="goal"
                min={1}
                max={7}
                type="number"
                defaultValue={profile.goal}
                required
              />
            </label>
            {profile.skills && (
              <SelectField
                label={profile.skillLabel}
                name="studySkill"
                defaultValue={profile.studySkill}
                choices={profile.skills}
              />
            )}
            {profile.budgetLabel && (
              <SelectField
                label={profile.budgetLabel}
                name="studyMinutes"
                defaultValue={String(profile.studyMinutes)}
                choices={{ 5: "5 min", 15: "15 min", 30: "30 min" }}
              />
            )}
            <SelectField
              name="zone"
              label="Zona horaria"
              choices={{ "Europe/Madrid": "Península y Baleares", "Atlantic/Canary": "Canarias" }}
              defaultValue={profile.zone}
            />
            <SelectField
              name="preference"
              label="Explicaciones"
              choices={preferences}
              defaultValue={profile.preference}
            />
          </div>
        </Form>
      </div>
      <ChangePassword email={profile.email} />
      <div className="panel grid justify-items-start gap-4">
        <h2 className="h4">Tus datos</h2>
        <a href="/api/progress?export=1" download className="text-link">
          Descargar mis datos
        </a>
        <details>
          <summary className="font-bold text-error">Eliminar mi cuenta</summary>
          <div className="mt-4">
            <Form path="auth/delete" label="Eliminar definitivamente" variant="outline">
              <p>{deletionWarning}</p>
              <PasswordField
                id="confirm"
                label="Confirma tu contraseña"
                name="password"
                required
                value={password}
                onChange={set}
              />
            </Form>
          </div>
        </details>
      </div>
    </div>
  );
}
export function Pending() {
  const [expired, set] = useState(false);
  useEffect(() => {
    let n = 0;
    const timer = setInterval(async () => {
      try {
        const r = await request("billing/status");
        if (r.active || !r.pending) {
          clearInterval(timer);
          location.replace("/mi-cuenta/suscripcion");
        }
      } catch {}
      if (++n === 10) {
        set(true);
        clearInterval(timer);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="grid gap-3" role="status">
      <p>Estamos confirmando el pago. Tu plan se actualizará cuando recibamos la confirmación.</p>
      {expired && (
        <p>
          Si sigue pendiente,{" "}
          <Link className="text-link" href="/ayuda">
            contacta con el equipo
          </Link>
          .
        </p>
      )}
      <button className="btn btn-primary-outline" onClick={() => location.reload()}>
        Actualizar estado
      </button>
    </div>
  );
}
