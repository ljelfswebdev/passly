import { useLanguage } from "../../ui/Language";

export function useCopy() {
  const { lang } = useLanguage();
  return (es, en) => (lang === "en" ? en : es);
}

export function stages(t) {
  return {
    research: t("Investigación", "Research"),
    interested: t("Con interés", "Interested"),
    demo: t("Demostración", "Demo"),
    pilot: t("Prueba", "Pilot"),
    won: t("Cliente", "Customer"),
    closed: t("Cerrado", "Closed"),
    blocked: t("No contactar", "Do not contact"),
  };
}

export function kinds(t) {
  return {
    email: t("Correo", "Email"),
    social: "Instagram",
    article: t("Artículo SEO", "SEO article"),
    template: t("Plantilla de correo", "Email template"),
  };
}

export function Field({ label, name, initial = "", rows = 0, ...props }) {
  return (
    <label className="field">
      {label}
      {rows ? (
        <textarea rows={rows} name={name} defaultValue={initial} {...props} />
      ) : (
        <input name={name} defaultValue={initial} {...props} />
      )}
    </label>
  );
}

export function Button({ children, primary = false, onClick = undefined, disabled = false }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={disabled}
      className={"btn btn-small " + (primary ? "btn-primary" : "btn-primary-outline")}
    >
      {children}
    </button>
  );
}

export function submit(callback) {
  return (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    callback(values);
  };
}

export const dollars = (micro) => "$" + (micro / 1000000).toFixed(4);
export const panel = "panel grid min-w-0 content-start gap-4";
export const actions = "flex flex-wrap items-center gap-2";
export const grid = "grid min-w-0 gap-4 sm:grid-cols-2";
