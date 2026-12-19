import SecurityLog from "@/components/admin/SecurityLog";
import { isJunior } from "@/lib/learning/juniors";
import IncomeReport from "@/components/admin/IncomeReport";
import Marketing from "@/components/admin/marketing/Marketing";
import { dashboard } from "@/lib/marketing/service";
import { control } from "@/lib/marketing/control";
import { euros } from "@/lib/billing/money";
import Prices from "@/components/admin/Prices";
import { priceList } from "@/lib/billing/prices";
import { paymentSettings } from "@/lib/billing/settings";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Blog from "@/components/admin/Blog";
import { cookies } from "next/headers";
import { AdminLanguage, LanguagePicker } from "@/components/admin/Language";
import { adminText, languageCookie, choicesIn } from "@/lib/admin/messages";
import { cloudReady } from "@/lib/admin/media";
import { mailProvider } from "@/lib/mail";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getAdminPath } from "@/lib/admin-path";
import { session } from "@/lib/auth";
import { store } from "@/lib/db";
import { catalogue, revision, published } from "@/lib/admin/catalogue";
import { adminMenu, can } from "@/lib/admin/definitions";
import {
  planName,
  membership,
  hasPlus,
  hasPaidPlus,
  hasBillingActivity,
  tierOverride,
} from "@/lib/billing/access";
import StudentAccess from "@/components/admin/StudentAccess";
import AdminChrome, { allowedMenu } from "@/components/admin/AdminChrome";
import AdminApp from "@/components/admin/AdminApp";
import { Access, ChangePassword, Form } from "@/components/account/Forms";
import Pages, { pageTitle } from "@/components/admin/Pages";
import { Workflow, ImportPanel } from "@/components/admin/Actions";
import { Section, Empty, Tag, Action, Brand } from "@/components/ui/Shared";
import SelectField from "@/components/ui/SelectField";
export const dynamic = "force-dynamic";
async function interfaceLanguage() {
  return (await cookies()).get(languageCookie)?.value === "es" ? "es" : "en";
}
export async function generateMetadata() {
  const tr = adminText(await interfaceLanguage());
  return { title: tr("Administración"), robots: { index: false, follow: false } };
}
const names = { published: "Publicado", draft: "Borrador", review: "Por revisar" };
function cataloguePlan(entry) {
  if (entry.access !== "plus") return entry.access;
  return entry.routes.some(isJunior) ? "juniors" : "plus";
}

function List({ tr, base, section, items, query, edit, template }) {
  const certificates = Object.fromEntries(
    items.filter((item) => item.draft.kind === "route").map(({ draft }) => [draft.id, draft.title]),
  );
  const kind = section === "certificados" ? "route" : section === "simulacros" ? "paper" : "lesson";
  const rows = items.filter(
    (i) =>
      i.draft.kind === kind &&
      (!query.estado || i.status === query.estado) &&
      (!query.plan || cataloguePlan(i.draft) === query.plan) &&
      (!query.ruta || i.draft.routes.includes(query.ruta)) &&
      (!query.q ||
        JSON.stringify([i.draft.id, i.draft.title, i.draft.module])
          .toLowerCase()
          .includes(String(query.q).toLowerCase())),
  );
  const byModule = [...new Set(rows.map((i) => i.draft.module))];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>
          {rows.length} {tr("registros")}
        </strong>
        {edit && (
          <div className="flex flex-wrap gap-2">
            {kind === "lesson" && template && (
              <Action size="small" href={base + "/temario/" + template + "?duplicar=1"}>
                {tr("Crear desde plantilla")}{" "}
              </Action>
            )}
            <Action size="small" variant="outline" href={base + "/importar"}>
              {tr("Importar JSON")}{" "}
            </Action>
          </div>
        )}
      </div>
      <form className="panel flex flex-wrap items-end gap-3 p-4 [&>.field]:flex-[1_1_150px]">
        <label className="field">
          {tr("Buscar")} <input type="search" name="q" defaultValue={query.q} />
        </label>
        <SelectField
          label={tr("Estado")}
          name="estado"
          choices={{ "": tr("Todos"), ...choicesIn(tr, names) }}
          defaultValue={query.estado}
        />
        {kind !== "route" && (
          <SelectField
            label={tr("Certificado")}
            name="ruta"
            defaultValue={query.ruta}
            choices={{ "": tr("Todos"), ...certificates }}
          />
        )}
        {kind !== "route" && (
          <SelectField
            label={tr("Acceso")}
            name="plan"
            defaultValue={query.plan}
            choices={{ "": tr("Todos"), free: tr("Gratis"), juniors: "Juniors", plus: "Plus" }}
          />
        )}
        <button className="btn btn-primary">{tr("Filtrar")}</button>
      </form>
      {byModule.map((m) => (
        <div key={m || kind} className="panel grid gap-3 p-5">
          <h2 className="h4">{m || tr(adminMenu[section])}</h2>
          {rows
            .filter((i) => i.draft.module === m)
            .map(({ draft: d, status }) => (
              <Link
                className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 hover:text-secondary"
                key={d.id}
                href={base + "/" + section + "/" + d.id}
              >
                <div>
                  <b>{d.title.en || d.title}</b>
                  <p className="body-small text-muted">
                    {d.id} · {d.title.es || d.slug}
                    {d.count ? " · " + d.count + " " + tr("preguntas") : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  {d.access && (
                    <Tag tone="grey">
                      {d.access === "free" ? tr("Gratis") : planName(cataloguePlan(d))}
                    </Tag>
                  )}
                  <Tag tone={status === "published" ? "green" : "blue"}>{tr(names[status])}</Tag>
                </div>
              </Link>
            ))}
        </div>
      ))}
    </>
  );
}
async function Overview({ tr, base, items, doc, user }) {
  const data = await published(doc);
  const issues =
    can(user, "support") || can(user, "review")
      ? await store().list("reports", { status: "pending" })
      : [];
  const attention = can(user, "billing") ? await store().list("events", { status: "failed" }) : [];
  const links = [
    ["temario?estado=draft", tr("Borradores"), items.filter((i) => i.status === "draft").length],
    ["temario?estado=review", tr("Por revisar"), items.filter((i) => i.status === "review").length],
    ["preguntas", tr("Preguntas publicadas"), data.lessons.reduce((n, t) => n + t.count, 0)],
    ["informes", tr("Avisos pendientes"), issues.length],
    ["alumnos", tr("Fallos de pago"), attention.length],
  ];
  if (can(user, "settings")) {
    const marketing = await control();
    links.push(["marketing", "Marketing", marketing.enabled ? tr("Activo") : tr("En pausa")]);
  }
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links
          .filter(([url]) => allowedMenu(user, url.split("?")[0]))
          .map(([url, label, count]) => (
            <Link
              key={url}
              className="panel grid gap-2 p-5 hover:border-secondary"
              href={base + "/" + url}
            >
              <span className="text-muted">{label}</span>
              <strong className="h2">{count}</strong>
            </Link>
          ))}
      </div>
      <div className="panel grid gap-4">
        <h2 className="h4">{tr("Cobertura publicada")}</h2>
        {data.profiles.map((r) => (
          <div className="grid gap-3 border-t border-line pt-4" key={r.id}>
            <h3 className="h5">{r.title}</h3>
            {[data.lessons, data.papers].map((collection, i) => {
              const list = collection.filter((t) => t.routes.includes(r.id)),
                free = list.filter((t) => t.access === "free").length,
                pct = Math.round((100 * free) / (list.length || 1));
              return (
                <div key={i} className="grid gap-2">
                  <p>
                    {i ? tr("Simulacros parciales") : tr("Temas")} · {free} {tr("de")} {list.length}{" "}
                    {tr("gratis")} ({pct} %)
                  </p>
                  <progress aria-label={tr("Acceso gratis")} value={pct} max={100} />
                  {(pct < 25 || pct > 35) && (
                    <p className="text-error">{tr("Revisar el reparto de acceso")}</p>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        <p>{tr("Faltan las grabaciones y los exámenes completos de ambos certificados.")}</p>
      </div>
    </>
  );
}
async function People({ tr, user, query, base, lang }) {
  const admin = can(user, "settings");
  const email = String(query.email || "")
    .trim()
    .toLowerCase();
  const billing = can(user, "billing");
  const codes = billing ? (await priceList()).codes : [];
  const filter = billing
    ? String(query.discount || "")
        .trim()
        .toUpperCase()
    : "";
  const page = Math.min(100000, Math.max(1, parseInt(query.page, 10) || 1));
  const criteria = email ? { email } : {};
  if (filter) {
    criteria.role = "student";
    criteria["billing.redemptions.code"] =
      filter === "*ANY" || filter === "*NONE" ? { $exists: filter === "*ANY" } : filter;
  }
  function href(number) {
    return (
      base + "/alumnos?" + new URLSearchParams({ email, discount: filter, page: String(number) })
    );
  }
  const results = await store().list(
    "users",
    criteria,
    "created",
    31,
    {
      password: 0,
      reset: 0,
      verify: 0,
      ...(!billing ? { billing: 0 } : {}),
    },
    (page - 1) * 30,
  );
  const rows = results.slice(0, 30);
  const events = can(user, "billing") ? await store().list("events", {}, "created", 50) : [];
  return (
    <>
      <div className="panel grid min-w-0 gap-4">
        {admin && (
          <p className="text-sm text-muted">
            {tr(
              "Busca por correo electrónico para cambiar el plan de un alumno. Los cambios de acceso no modifican los cobros ni los permisos del equipo.",
            )}
          </p>
        )}
        <form className="flex flex-wrap items-end gap-3">
          <label className="field min-w-0 flex-[1_1_240px]">
            {tr("Correo electrónico")} <input name="email" type="email" defaultValue={email} />
          </label>
          {billing && (
            <SelectField
              label={tr("Código de descuento")}
              name="discount"
              defaultValue={filter}
              choices={{
                "": tr("Todos"),
                "*ANY": tr("Con descuento"),
                "*NONE": tr("Sin descuento"),
                ...Object.fromEntries(codes.map((row) => [row.code, row.code])),
              }}
            />
          )}
          <button className="btn btn-primary">{tr("Buscar")}</button>
          {(email || filter) && (
            <Link href={base + "/alumnos"} className="btn btn-primary-outline">
              {tr("Borrar búsqueda")}
            </Link>
          )}
        </form>
      </div>
      {!rows.length && <Empty title={tr("No se han encontrado cuentas.")} />}
      {rows.map((u) => {
        const student = u.role === "student" && u.active;
        const tier = tierOverride(u);
        const plus = hasPlus(u);
        return (
          <article
            key={u._id}
            aria-labelledby={"account-" + u._id}
            className="panel grid min-w-0 gap-4"
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="grid min-w-0 gap-1 wrap-anywhere">
                <h2 id={"account-" + u._id} className="h5">
                  {u.name}
                </h2>
                <p className="text-sm text-muted">
                  {u.email} · {u.verifiedAt ? tr("Verificado") : tr("Sin verificar")}
                </p>
              </div>
              {student && (
                <Tag tone={plus ? "gold" : "blue"}>
                  {planName(membership(u)) || tr("Gratis")} ·{" "}
                  {tier === "auto" ? tr("Automático") : tr("Manual")}
                </Tag>
              )}
              {u.role === "admin" && <Tag tone="grey">Admin</Tag>}
            </div>
            {can(user, "billing") && u.billing?.customer && (
              <p className="text-sm text-muted wrap-anywhere">
                Stripe · {u.billing.customer} {u.billing.status && "· " + u.billing.status}
              </p>
            )}
            {billing &&
              u.billing?.redemptions?.map((entry) => (
                <div className="flex flex-wrap items-center gap-2 text-sm" key={entry.subscription}>
                  <Tag tone="green">{entry.code}</Tag>
                  <strong>
                    {euros(entry.amount)} {tr("al mes")}
                  </strong>
                  <time dateTime={new Date(entry.created).toISOString()} className="text-muted">
                    {new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-ES", {
                      dateStyle: "medium",
                      timeZone: "Europe/Madrid",
                    }).format(entry.created)}
                  </time>
                </div>
              ))}
            {admin && student && (
              <div className="grid min-w-0 gap-2 border-t border-line pt-4">
                <StudentAccess
                  id={u._id}
                  version={u.v}
                  current={tier}
                  paid={hasPaidPlus(u) && planName(u.billing.agreement?.plan ?? "plus")}
                  billing={hasBillingActivity(u)}
                />
                {u.tierChange?.at && (
                  <p className="text-xs text-muted">
                    {tr("Último cambio de plan")} ·{" "}
                    {new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-ES", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Europe/Madrid",
                    }).format(u.tierChange.at)}{" "}
                    (Madrid)
                  </p>
                )}
              </div>
            )}
            {admin && u.role !== "admin" && u.verifiedAt && (
              <details className="min-w-0 border-t border-line pt-3" open={!student}>
                <summary className="cursor-pointer text-sm font-bold text-secondary">
                  {tr("Permisos del equipo")}
                </summary>
                <div className="mt-4">
                  <Form
                    path="admin/role"
                    data={{ id: u._id }}
                    label={tr("Guardar rol")}
                    variant="outline"
                    reload
                  >
                    <SelectField
                      label={tr("Permisos")}
                      name="role"
                      defaultValue={u.role}
                      choices={{
                        student: tr("Alumno"),
                        editor: "Editor",
                        reviewer: tr("Revisor"),
                        billing: tr("Facturación"),
                        support: tr("Soporte"),
                      }}
                    />
                  </Form>
                </div>
              </details>
            )}
          </article>
        );
      })}
      {(page > 1 || results.length > 30) && (
        <nav className="flex justify-between gap-4">
          {page > 1 && (
            <Link className="text-link" href={href(page - 1)}>
              {tr("Anterior")}
            </Link>
          )}
          {results.length > 30 && (
            <Link className="text-link" href={href(page + 1)}>
              {tr("Siguiente")}
            </Link>
          )}
        </nav>
      )}
      {events
        .filter((e) => e.requiresReview || e.status === "failed")
        .map((e) => (
          <p className="panel" key={e._id}>
            {e.type} · {e._id} · {e.status}
          </p>
        ))}
    </>
  );
}
async function Reports({ tr, user }) {
  const items = await store().list("reports", { status: "pending" });
  return items.length ? (
    items.map((q) => (
      <div key={q._id} className="panel grid gap-4">
        <h2 className="h5">{q.question}</h2>
        <p>{q.prompt}</p>
        {q.translation && (
          <p className="rounded-lg bg-tint p-4">
            {tr("Traducción propuesta")} · <strong lang="en">{q.translation}</strong>
          </p>
        )}
        <p className="text-sm text-muted">
          {tr("Versión")} · {q.revision?.slice(0, 8)}
        </p>
        {can(user, "support") && (
          <Form
            path="admin/resolve"
            label={tr("Marcar como resuelto")}
            reload
            data={{ id: q._id }}
          />
        )}
      </div>
    ))
  ) : (
    <Empty title={tr("No hay avisos pendientes")} />
  );
}
export default async function Admin(props) {
  const lang = await interfaceLanguage();
  return (
    <AdminLanguage lang={lang}>
      <Screen {...props} lang={lang} />
    </AdminLanguage>
  );
}
async function Screen({ params, searchParams, lang }) {
  const tr = adminText(lang);
  const [{ slug = [] }, query, { user }] = await Promise.all([params, searchParams, session()]);
  const [section = "", id] = slug,
    base = "/" + getAdminPath();
  const loginPage = section === "login" && slug.length === 1;
  if (!user || (user.role === "student" && (loginPage || !section)))
    return (
      <main id="contenido">
        <Section layout="grid justify-items-center gap-8">
          <div className="flex w-full max-w-[510px] flex-wrap items-center justify-between gap-3">
            <Brand />
            <ThemeToggle />
            <LanguagePicker />
          </div>
          <Access
            action="login"
            resetDone={query.restablecida === "1"}
            staff
            next={loginPage || !section ? base : base + "/" + slug.join("/")}
          />
        </Section>
      </main>
    );
  if (loginPage) redirect(base);
  if (section === "portada" && !id) redirect(base + "/paginas/portada");
  if (
    user.role === "student" ||
    !Object.hasOwn(adminMenu, section) ||
    !allowedMenu(user, section) ||
    slug.length > 2
  )
    notFound();
  if (section === "marketing") {
    if (id) notFound();
    return (
      <AdminChrome lang={lang} base={base} section={section} user={{ role: user.role }}>
        <Marketing base={base} data={await dashboard(user)} />
      </AdminChrome>
    );
  }
  if (section === "ingresos") {
    if (id) notFound();
    return (
      <AdminChrome lang={lang} base={base} section={section} user={{ role: user.role }}>
        <IncomeReport user={user} query={query} base={base} lang={lang} />
      </AdminChrome>
    );
  }
  if (["paginas", "menus", "formularios", "envios"].includes(section)) {
    return (
      <AdminChrome
        lang={lang}
        base={base}
        section={section}
        user={{ role: user.role }}
        title={section === "paginas" && id ? pageTitle(id, lang) : null}
      >
        <Pages {...{ base, lang, section, id, query }} />
      </AdminChrome>
    );
  }
  if (section === "blog") {
    const title = id ? tr(id === "new" ? "Nuevo artículo" : "Editar artículo") : "Blog";
    return (
      <AdminChrome
        lang={lang}
        base={base}
        section={section}
        title={title}
        user={{ role: user.role }}
      >
        <Blog user={user} base={base} id={id} query={query} lang={lang} />
      </AdminChrome>
    );
  }
  const doc = await catalogue(),
    items = Object.values(doc.items);
  const template = items
    .filter((i) => i.draft.kind === "lesson")
    .sort((a, b) => a.draft.order - b.draft.order)[0]?.draft.id;
  const entry = id && Object.hasOwn(doc.items, id) ? doc.items[id] : null;
  const listing = ["temario", "preguntas", "simulacros", "certificados"].includes(section);
  if (id && (!entry || !listing)) notFound();
  const edit = can(user, "edit");
  const duplicate = !!(edit && entry?.draft.kind === "lesson" && query.duplicar);
  const title = entry
    ? duplicate
      ? tr("Nuevo tema")
      : entry.draft.title.en || entry.draft.title
    : null;
  return (
    <AdminChrome lang={lang} base={base} section={section} title={title} user={{ role: user.role }}>
      {!section && <Overview tr={tr} base={base} doc={doc} items={items} user={user} />}
      {listing && !entry && <List tr={tr} {...{ base, section, items, query, edit, template }} />}
      {entry && (
        <>
          {!duplicate && (
            <div className="flex flex-wrap items-center gap-3">
              <Tag>{tr(names[entry.status])}</Tag>
              {entry.status !== "published" && entry.live && (
                <p>{tr("Hay una revisión anterior publicada.")}</p>
              )}
              {edit && (
                <a className="text-link" href={"/api/admin/export?id=" + id} download>
                  {tr("Exportar JSON")}{" "}
                </a>
              )}
              {edit && entry.draft.kind === "lesson" && (
                <Action
                  href={base + "/temario/" + id + "?duplicar=1"}
                  size="small"
                  variant="outline"
                >
                  {tr("Duplicar")}{" "}
                </Action>
              )}
              {edit && entry.status === "draft" && (
                <Workflow action="review" version={doc.v} label={tr("Enviar a revisión")} id={id} />
              )}
              {can(user, "review") && entry.status === "review" && (
                <Workflow
                  action="publish"
                  version={doc.v}
                  label={tr("Publicar revisión")}
                  id={id}
                />
              )}
            </div>
          )}
          <AdminApp
            imageReady={cloudReady() && can(user, "settings")}
            key={id + duplicate + doc.v}
            initial={await revision(entry.draft.hash)}
            version={doc.v}
            editable={edit}
            duplicate={duplicate}
            base={base}
            questions={section === "preguntas"}
          />
        </>
      )}
      {section === "importar" && (
        <>
          <ImportPanel />
          <div className="panel flex flex-wrap items-center gap-6">
            <a href="/api/admin/export" download className="text-link">
              {tr("Exportar banco de gramática")}{" "}
            </a>
            {template && (
              <a href={"/api/admin/export?id=" + template} download className="text-link">
                {tr("Plantilla de ejemplo")}{" "}
              </a>
            )}
            {doc.lastImport && (
              <Workflow
                action="undo"
                version={doc.v}
                id={doc.lastImport}
                label={tr("Deshacer última importación")}
              />
            )}
          </div>
        </>
      )}
      {section === "informes" && <Reports tr={tr} user={user} />}
      {section === "alumnos" && can(user, "billing") && (
        <Action href={base + "/ingresos"}>{tr("Alumnos e ingresos")}</Action>
      )}
      {section === "alumnos" && (
        <People tr={tr} user={user} query={query} base={base} lang={lang} />
      )}
      {section === "precios" && (
        <Prices settings={await paymentSettings()} list={await priceList()} />
      )}
      {section === "ajustes" && (
        <div className="panel">
          <div className="mb-6 flex flex-wrap gap-2">
            <Tag>
              {tr("Correo")} · {mailProvider() || tr("Sin configurar")}
            </Tag>
            <Tag>Cloudinary · {cloudReady() ? tr("Configurado") : tr("Sin configurar")}</Tag>
          </div>
          <div className="flex flex-wrap gap-3">
            <Action href={base + "/precios"}>{tr("Precios")}</Action>
            <Action href={base + "/paginas"}>{tr("Páginas")}</Action>
            <a className="btn btn-primary-outline" href="/api/admin/backup" download>
              {tr("Exportar todo el contenido")}
            </a>
          </div>
        </div>
      )}
      {section === "ajustes" && <ChangePassword email={user.email} />}
      {section === "ajustes" && <SecurityLog user={user} lang={lang} />}
      {section === "estilos" && (
        <div className="panel grid justify-items-start gap-5">
          <Brand />
          <h2>{tr("Título de sección")}</h2>
          <h3>{tr("Subtítulo")}</h3>
          <p className="body-large">{tr("Texto de introducción")}</p>
          <p className="body">{tr("Texto normal")}</p>
          <p className="body-small">{tr("Texto secundario")}</p>
          <Tag>{tr("Gratis")}</Tag>
          {["gold", "primary", "blue", "outline"].map((v) => (
            <Action href={base} key={v} variant={v}>
              {tr("Continuar")}{" "}
            </Action>
          ))}
        </div>
      )}
    </AdminChrome>
  );
}
