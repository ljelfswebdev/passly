import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "../ui/Icon";
import SiteEditor from "./SiteEditor";
import { cloudReady } from "@/lib/admin/media";
import { siteDocument, formEditorData } from "@/lib/admin/site";
import { menuEditorData } from "@/lib/admin/structure";
import Submissions from "./Submissions";

const pages = [
  ["retos", "A2–C1 challenges", "Retos A2–C1", "/practicar", ["challenges"]],
  [
    "juniors",
    "Juniors and memberships",
    "Juniors y suscripciones",
    "/juniors",
    ["juniors", "adventures"],
  ],
  ["portada", "Homepage", "Portada", "/", ["guest", "member", "homepage", "faq"]],
  ["contacto", "Contact", "Contacto", "/contacto", ["contact"]],
  ["gramatica", "Grammar", "Gramática", "/gramatica", ["listings"], "grammar"],
  ["practicar", "Practice", "Práctica", "/practicar", ["listings"], "practice"],
  ["simulacros", "Mock exams", "Simulacros", "/simulacros", ["listings"], "mocks"],
  ["listening", "Listening practice", "Práctica auditiva", "/listening", ["listings"], "listening"],
  ["blog", "Blog", "Blog", "/blog", ["listings"], "blog"],
  [
    "vocabulario",
    "Vocabulary and study tools",
    "Vocabulario y herramientas",
    "/vocabulario",
    ["studio"],
  ],
  ["clases", "Classrooms", "Clases", "/profesores", ["classroom", "teacherEnglish"]],
  ["precios", "Plans and pricing", "Planes y precios", "/precios", ["pricing"]],
  [
    "requisitos",
    "Requirements and certificates",
    "Requisitos y certificados",
    "/requisitos",
    ["requirements"],
  ],
  ["diagnostico", "Diagnostic", "Diagnóstico", "/diagnostico", ["diagnosticPage", "diagnostic"]],
  [
    "como-practicar",
    "Exercise guide and examples",
    "Guía de ejercicios y ejemplos",
    "/como-practicar",
    ["guide", "instructions", "demos", "dialogue"],
  ],
  ["preguntas-frecuentes", "FAQs", "Preguntas frecuentes", "/preguntas-frecuentes", ["faq"]],
  ["ayuda", "Help", "Ayuda", "/ayuda", ["ayuda"]],
  ["cuenta", "Sign-in and registration", "Acceso y registro", "/login", ["account"]],
  ["privacidad", "Privacy", "Privacidad", "/privacidad", ["privacidad"]],
  [
    "cookies",
    "Cookies and consent",
    "Cookies y consentimiento",
    "/cookies",
    ["cookies", "cookieBanner"],
  ],
  ["condiciones", "Terms", "Condiciones", "/condiciones", ["condiciones"]],
  ["aviso-legal", "Legal notice", "Aviso legal", "/aviso-legal", ["aviso-legal"]],
  ["general", "Site title and footer", "Título y pie del sitio", "/", ["general"]],
];
export function pageTitle(id, lang) {
  return pages.find((row) => row[0] === id)?.[lang === "en" ? 1 : 2];
}
export default async function Pages({ base, lang, id, section, query }) {
  const en = lang === "en";
  if (section === "envios") return <Submissions {...{ base, id, en, query }} />;
  if (section === "paginas" && !id)
    return (
      <div className="panel grid gap-2">
        {pages.map(([key, english, spanish, path]) => (
          <Link
            className="group flex min-w-0 items-center gap-3 rounded-xl border border-line p-3 transition hover:border-secondary hover:bg-tint sm:p-4"
            key={key}
            href={base + "/paginas/" + key}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-tint text-secondary">
              <Icon name={key === "portada" ? "home" : key === "contacto" ? "mail" : "pages"} />
            </span>
            <span className="min-w-0 grow wrap-anywhere font-bold">
              {en ? english : spanish}
              <small className="block text-sm font-normal text-muted">
                {key === "general" ? (en ? "Site settings" : "Ajustes del sitio") : path}
              </small>
            </span>
            <span className="hidden text-sm font-bold text-secondary sm:inline">
              {en ? "Edit" : "Editar"}
            </span>
            <Icon
              className="shrink-0 text-secondary transition-transform group-hover:translate-x-1"
              name="arrow"
            />
          </Link>
        ))}
      </div>
    );
  const site = await siteDocument();
  if (section !== "paginas") {
    if (id) notFound();
    const initial =
      section === "menus"
        ? { menus: menuEditorData(site.fields) }
        : { forms: formEditorData(site) };
    return <SiteEditor key={section} initial={initial} version={site.v} />;
  }
  const page = pages.find((p) => p[0] === id);
  if (!page) notFound();
  if (page[5] && !site.fields.listings[page[5]]) notFound();
  const initial = Object.fromEntries(
    page[4].map((k) => [
      k,
      ["adventures", "challenges"].includes(k)
        ? (site[k] ?? null)
        : k === "diagnostic"
          ? site.diagnostic
          : site.fields[k],
    ]),
  );
  return (
    <>
      <div className="flex flex-wrap justify-between gap-3 text-sm">
        <Link className="text-link inline-flex items-center gap-2" href={base + "/paginas"}>
          <Icon name="back" size={17} />
          {en ? "All pages" : "Todas las páginas"}
        </Link>
        {["juniors", "precios", "clases"].includes(id) && (
          <Link className="text-link" href={base + "/precios"}>
            {en ? "Edit subscription prices" : "Editar precios de suscripción"}
          </Link>
        )}
        {id === "contacto" && (
          <Link className="text-link" href={base + "/formularios"}>
            {en ? "Edit form and notification email" : "Editar formulario y correo de aviso"}
          </Link>
        )}
        <Link className="text-link inline-flex items-center gap-2" href={page[3]} target="_blank">
          {en ? "View page" : "Ver página"}
          <Icon name="up" size={17} />
        </Link>
      </div>
      <SiteEditor
        key={id}
        initial={initial}
        listing={page[5]}
        version={site.v}
        ready={cloudReady()}
        diagnosticPage={site.fields.diagnosticPage}
      />
    </>
  );
}
