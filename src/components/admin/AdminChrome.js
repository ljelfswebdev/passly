import ConfirmIdentity from "./ConfirmIdentity";
import ThemeToggle from "../ui/ThemeToggle";
import { adminText } from "@/lib/admin/messages";
import { LanguagePicker } from "./Language";
import Icon from "../ui/Icon";
import Link from "next/link";
import { Brand, Section, Tag } from "../ui/Shared";
import { adminMenu, can } from "@/lib/admin/definitions";
import { Form } from "../account/Forms";
export function allowedMenu(user, key) {
  if (key === "marketing") return can(user, "settings");
  if (key === "ingresos") return can(user, "billing");
  if (key === "alumnos") return can(user, "support") || can(user, "billing");
  if (key === "informes") return can(user, "support") || can(user, "review");
  if (["precios", "ajustes", "paginas", "menus", "formularios", "envios"].includes(key))
    return can(user, "settings");
  if (key === "importar" || key === "blog") return can(user, "edit");
  return !key || key === "estilos" || can(user, "edit") || can(user, "review");
}
export default function AdminChrome({ base, section, user, children, title, lang }) {
  const tr = adminText(lang);
  const icons = {
    "": "home",
    paginas: "pages",
    menus: "menu",
    formularios: "paper",
    envios: "mail",
    temario: "book",
    preguntas: "list",
    simulacros: "paper",
    certificados: "cap",
    blog: "pencil",
    importar: "layers",
    informes: "flag",
    alumnos: "user",
    ingresos: "chart",
    marketing: "star",
    precios: "card",
    ajustes: "building",
    estilos: "star",
  };
  return (
    <>
      <ConfirmIdentity />
      <header className="border-b border-line bg-surface">
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-5">
              <Brand />
              <span className="hidden sm:inline-flex">
                <Tag>
                  {tr("Administración")} · {user.role}
                </Tag>
              </span>
            </div>
            <div className="flex items-center gap-5">
              <Link
                className="hidden items-center gap-1.5 font-semibold hover:text-secondary md:flex"
                href="/"
              >
                {tr("Sitio web")}
                <Icon name="up" size={16} />
              </Link>
              <Link className="text-link hidden sm:inline" href="/mi-cuenta">
                {tr("Mi cuenta")}
              </Link>
              <ThemeToggle />
              <LanguagePicker />
            </div>
          </div>
        </div>
      </header>
      <main id="contenido">
        <Section spacing="small" layout="grid items-start gap-7 lg:grid-cols-[224px_minmax(0,1fr)]">
          <div className="panel grid gap-4 p-3 lg:sticky lg:top-5 lg:max-h-[calc(100dvh-40px)] lg:overflow-y-auto">
            <nav
              aria-label={tr("Administración")}
              className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1"
            >
              {Object.entries(adminMenu)
                .filter(([k]) => allowedMenu(user, k))
                .map(([k, label]) => (
                  <Link
                    key={k}
                    aria-current={section === k ? "page" : undefined}
                    className="flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-sm font-semibold sm:px-3 hover:bg-tint aria-[current]:bg-navy aria-[current]:text-white"
                    href={base + (k ? "/" + k : "")}
                  >
                    <Icon name={icons[k]} size={17} />
                    {tr(label)}
                  </Link>
                ))}
            </nav>
            <Form path="auth/logout" label={tr("Cerrar sesión")} variant="outline" />
          </div>
          <div className="grid min-w-0 gap-5">
            <div className="text-sm text-muted">
              <Link className="hover:underline" href={base}>
                {tr("Administración")}
              </Link>{" "}
              {section && (
                <>
                  /{" "}
                  <Link className="hover:underline" href={section ? base + "/" + section : base}>
                    {tr(adminMenu[section])}
                  </Link>
                </>
              )}
            </div>
            <h1 className="h2">{title || tr(adminMenu[section]) || tr("Panel")}</h1>
            {children}
          </div>
        </Section>
      </main>
    </>
  );
}
