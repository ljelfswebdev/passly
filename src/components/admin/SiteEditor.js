"use client";
import ChallengeEditor from "./ChallengeEditor";
import AdventureEditor from "./AdventureEditor";
import { juniorLabels } from "@/lib/learning/junior-labels";
import { coachLabels, coachControls } from "@/lib/learning/coach-labels";
import { studioLabels } from "@/lib/learning/studio-labels";
import { teacherEnglishLabels } from "@/lib/classroom/teacher-labels";
import { classroomLabels } from "@/lib/classroom/labels";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import SelectField from "../ui/SelectField";
import { useLanguage } from "../ui/Language";
import CoverField from "./CoverField";
import HomeBanner from "../HomeBanner";
import { request } from "@/lib/client";
import { formats } from "@/lib/learning/exercises";
import Tabs from "./Tabs";
import { MenuEditor, FormsEditor } from "./CollectionEditors";

const labels = {
  challenges: ["A2–C1 challenges", "Retos A2–C1"],
  adventures: ["Dino adventures", "Aventuras de Dino"],
  juniors: ["Juniors", "Juniors"],
  studio: ["Study tools", "Herramientas de estudio"],

  search: ["Search and sharing", "Buscadores y redes sociales"],
  lessonLabel: ["Grammar title prefix", "Título de gramática"],
  exerciseLabel: ["Practice title prefix", "Título de ejercicios"],
  relatedGuides: ["Related guides", "Guías relacionadas"],
  a2: ["A2 Key", "A2 Key"],
  b1: ["B1 Preliminary", "B1 Preliminary"],
  b2: ["B2 First", "B2 First"],
  c1: ["C1 Advanced", "C1 Advanced"],
  classroom: ["Classrooms", "Clases"],
  teacherEnglish: ["Teacher dashboard · English", "Panel del profesor · Inglés"],
  testAccessNotice: ["Test account access", "Acceso con cuenta de prueba"],
  testMailNotice: ["Test email restriction", "Aviso de correo en pruebas"],
  termsLink: ["Terms link", "Enlace a las condiciones"],
  eligibility: ["Student age requirement", "Edad para el registro"],
  teacherEligibility: ["Teacher age requirement", "Edad para profesores"],
  agreement: ["Terms acceptance", "Aceptación de condiciones"],
  privacyLink: ["Privacy notice link", "Enlace a privacidad"],
  transfer: ["Import local activity", "Vincular actividad local"],
  contact: ["Contact", "Contacto"],
  helpTitle: ["Help heading", "Título de ayuda"],
  helpText: ["Help text", "Texto de ayuda"],
  cookieBanner: ["Consent popup", "Aviso de cookies"],
  accept: ["Accept button", "Botón de aceptación"],
  reject: ["Reject button", "Botón de rechazo"],
  manage: ["Preferences link", "Enlace de preferencias"],
  policy: ["Cookie policy link", "Enlace a la política de cookies"],
  login: ["Sign in", "Iniciar sesión"],
  register: ["Register", "Registro"],
  forgot: ["Forgotten password", "Contraseña olvidada"],
  reset: ["Reset password", "Restablecer contraseña"],
  verify: ["Verify email", "Verificar correo"],
  gramatica: ["Grammar", "Gramática"],
  practicar: ["Practice", "Práctica"],
  simulacros: ["Mock exams", "Simulacros"],
  precios: ["Pricing", "Precios"],
  requisitos: ["Requirements", "Requisitos"],
  "como-practicar": ["How to practise", "Cómo practicar"],
  "preguntas-frecuentes": ["FAQs", "Preguntas frecuentes"],
  attempts: ["Attempts", "Intentos"],
  freeButton: ["Free plan button", "Botón del plan gratuito"],
  freeDetails: ["Free plan details", "Detalles del plan gratuito"],
  freeTitle: ["Free plan heading", "Título del plan gratuito"],
  plusButton: ["Plus button", "Botón de Plus"],
  plusDetails: ["Plus details", "Detalles de Plus"],
  plusTitle: ["Plus heading", "Título de Plus"],
  comingSoon: ["Coming soon badge", "Etiqueta de próximo lanzamiento"],
  openTitle: ["Free access plan", "Plan de acceso gratuito"],
  openIntro: ["Free access introduction", "Introducción de acceso gratuito"],
  openHeading: ["Free access heading", "Título de acceso gratuito"],
  openDetails: ["Coming soon details", "Descripción del próximo lanzamiento"],
  discountLabel: ["Discount code label", "Etiqueta del código de descuento"],
  discountApplied: ["Discount confirmation", "Confirmación de descuento"],
  applyCode: ["Apply code button", "Botón de aplicar código"],
  checkoutButton: ["Checkout button", "Botón de pago"],
  termLabel: ["Billing period heading", "Título del periodo de facturación"],
  monthlyTerm: ["One month", "Un mes"],
  quarterlyTerm: ["Three months", "Tres meses"],
  annualTerm: ["One year", "Un año"],
  bestValue: ["Annual best value badge", "Etiqueta de mejor precio anual"],
  savingsLabel: ["Savings · {amount} {percent}", "Ahorro · {amount} {percent}"],
  equivalentLabel: ["Monthly equivalent · {amount}", "Equivalente mensual · {amount}"],
  savingsBasis: ["Savings comparison", "Referencia del ahorro"],
  lessonCount: ["Lesson count · {n}", "Número de temas · {n}"],
  questionCount: ["Question count · {n}", "Número de preguntas · {n}"],
  paperCount: ["Mock exam count · {n}", "Número de simulacros · {n}"],
  progress: ["Progress", "Progreso"],
  button: ["Button", "Botón"],
  certificateLabel: ["Certificate label", "Etiqueta del certificado"],
  replay: ["Replay audio", "Repetir audio"],
  listenTwice: ["Playback counter", "Contador de escuchas"],
  audioClock: ["Listening timer start", "Inicio del cronómetro de Listening"],
  afterReview: ["Transcript availability", "Acceso a la transcripción"],
  transcript: ["Transcript label", "Etiqueta de transcripción"],
  audioError: ["Audio error", "Error de audio"],
  samplesLabel: ["Official samples link", "Enlace a modelos oficiales"],
  formatLinkText: ["Exam format link text", "Texto del enlace al formato del examen"],
  formatTitle: ["Exam format heading", "Título del formato del examen"],
  shortSource: ["Short source label", "Nombre corto de la fuente"],
  sourceLabel: ["Official source link text", "Texto del enlace a la fuente oficial"],
  subtitle: ["Subheading", "Subtítulo"],
  year: ["Year heading", "Título del año"],
  otherTitle: ["Other tasks heading", "Título de otras tareas"],
  rulesTitle: ["Grading heading", "Título de corrección"],
  es: ["Spanish", "Español"],
  en: ["English", "Inglés"],
  groups: ["Groups", "Grupos"],
  items: ["Items", "Elementos"],
  replacements: ["Replacement choices", "Opciones de sustitución"],
  tiles: ["Available tiles", "Fichas disponibles"],
  turns: ["Dialogue in order", "Diálogo en orden"],
  match: ["Matching", "Asociar"],
  order: ["Written word order", "Ordenar por escrito"],
  speaking: ["Speaking", "Expresión oral"],
  writing: ["Writing", "Expresión escrita"],
  single: ["Multiple choice", "Opción única"],
  sort: ["Sort cards", "Clasificar tarjetas"],
  gap: ["Fill the gap", "Completar el hueco"],
  arrange: ["Word order", "Ordenar la frase"],
  guest: ["Guests", "Invitados"],
  member: ["Signed-in users", "Usuarios con sesión"],
  homepage: ["Page sections", "Secciones"],
  faq: ["FAQs", "Preguntas frecuentes"],
  general: ["Site, menus and footer", "Sitio, menús y pie"],
  listings: ["Listing pages", "Páginas de listado"],
  pricing: ["Plans and pricing", "Planes y precios"],
  requirements: ["Requirements and certificates", "Requisitos y certificados"],
  diagnosticPage: ["Diagnostic introduction", "Introducción al diagnóstico"],
  route: ["Qualification", "Certificado"],
  diagnostic: ["Diagnostic questions", "Preguntas del diagnóstico"],
  guide: ["How to practise", "Cómo practicar"],
  instructions: ["Exercise instructions", "Instrucciones de ejercicios"],
  demos: ["Interactive examples", "Ejemplos interactivos"],
  dialogue: ["Dialogue replies", "Respuestas de diálogo"],
  privacidad: ["Privacy", "Privacidad"],
  cookies: ["Cookies", "Cookies"],
  condiciones: ["Terms", "Condiciones"],
  "aviso-legal": ["Legal notice", "Aviso legal"],
  ayuda: ["Help", "Ayuda"],
  eyebrow: ["Label above heading", "Etiqueta superior"],
  heading: ["Main heading", "Titular"],
  highlight: ["Highlighted text", "Texto destacado"],
  ending: ["Closing line", "Línea final"],
  intro: ["Introduction", "Introducción"],
  primary: ["Main button", "Botón principal"],
  primaryLink: ["Main button link", "Enlace principal"],
  secondary: ["Second button", "Segundo botón"],
  secondaryLink: ["Second button link", "Segundo enlace"],
  benefits: ["Benefits, one per line", "Ventajas, una por línea"],
  resume: ["Resume link for returning guests", "Enlace para retomar la sesión"],
  features: ["Resource cards", "Tarjetas de recursos"],
  steps: ["Steps", "Pasos"],
  title: ["Title", "Título"],
  copy: ["Text", "Texto"],
  link: ["Link", "Enlace"],
  questions: ["Questions", "Preguntas"],
  prompt: ["Prompt", "Enunciado"],
  options: ["Choices", "Opciones"],
  accepted: ["Accepted answers", "Respuestas admitidas"],
  feedback: ["Explanation", "Explicación"],
  answer: ["Correct option", "Opción correcta"],
  text: ["Text", "Texto"],
  answers: ["Question responses", "Respuestas a preguntas"],
  responses: ["Statement responses", "Respuestas a afirmaciones"],
  sections: ["Sections", "Secciones"],
  rules: ["Grading rules", "Reglas de corrección"],
  nav: ["Main menu", "Menú principal"],
  footerLinks: ["Footer links", "Enlaces del pie"],
  footer: ["Footer", "Pie"],
  source: ["Official URL", "URL oficial"],
  description: ["Description", "Descripción"],
  label: ["Label", "Etiqueta"],
  notice: ["Notice", "Aviso"],
  grammar: ["Grammar", "Gramática"],
  practice: ["Practice", "Práctica"],
  tracks: ["Question count label", "Etiqueta para el número de preguntas"],
  showMore: ["Expand listening list", "Ampliar lista de audios"],
  showLess: ["Collapse listening list", "Reducir lista de audios"],
  related: ["Questions for the same recording", "Preguntas de la misma grabación"],
  descriptor: ["Brand subtitle", "Subtítulo de marca"],
  nextPaper: ["Next paper", "Siguiente prueba"],
  examProgress: ["Exam progress", "Progreso del examen"],
  bankTitle: ["Practice catalogue", "Catálogo de práctica"],
  skillLabel: ["Skill filter label", "Etiqueta del filtro de destreza"],
  skillAll: ["All skills", "Todas las destrezas"],
  skillReading: ["Reading option", "Opción de lectura"],
  skillWriting: ["Writing option", "Opción de expresión escrita"],
  skillListening: ["Listening option", "Opción de comprensión auditiva"],
  skillSpeaking: ["Speaking option", "Opción de expresión oral"],
  skillUse: ["Use of English option", "Opción de uso del inglés"],
  mocks: ["Mock exams", "Simulacros"],
  showFeatures: ["Show resources", "Mostrar recursos"],
  showExams: ["Show certificates", "Mostrar certificados"],
  showSteps: ["Show how it works", "Mostrar cómo funciona"],
  showPlans: ["Show plans", "Mostrar planes"],
  showFaq: ["Show FAQs", "Mostrar preguntas frecuentes"],
  showEnd: ["Show final call to action", "Mostrar llamada final"],
  examLabel: ["Certificate label", "Etiqueta del certificado"],
  examTitle: ["Certificate heading", "Título del certificado"],
  compare: ["Comparison link text", "Texto de comparación"],
  compareLink: ["Comparison link", "Enlace de comparación"],
  help: ["Help prompt", "Pregunta de ayuda"],
  helpButton: ["Help button", "Botón de ayuda"],
  helpLink: ["Help link", "Enlace de ayuda"],
  stepsLabel: ["Steps label", "Etiqueta de pasos"],
  stepsTitle: ["Steps heading", "Título de pasos"],
  plansLabel: ["Plans label", "Etiqueta de planes"],
  plansTitle: ["Plans heading", "Título de planes"],
  faqLabel: ["FAQ label", "Etiqueta de preguntas"],
  faqTitle: ["FAQ heading", "Título de preguntas"],
  helpCentre: ["Help centre link", "Enlace al centro de ayuda"],
  endTitle: ["Final heading", "Título final"],
  endButton: ["Final button", "Botón final"],
  endLink: ["Final link", "Enlace final"],
  resources: ["Resource section label", "Etiqueta de recursos"],
};
function caption(key, en) {
  return (
    labels[key]?.[en ? 0 : 1] ||
    (!en && formats[key]) ||
    key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
  );
}
function EditValue({ field, value, change, en, label, choices }) {
  const title =
    label ||
    (field === "benefits" && Array.isArray(value)
      ? en
        ? "Benefits"
        : "Ventajas"
      : caption(field, en));
  if (choices)
    return <SelectField label={title} value={value} onChange={change} choices={choices} />;
  if (typeof value === "boolean")
    return (
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-background px-3 text-sm font-bold">
        <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
        {title}
      </label>
    );
  if (typeof value === "string") {
    const long =
      ["intro", "copy", "benefits", "notice", "description", "prompt", "es", "en"].includes(
        field,
      ) ||
      /^(sections|rules|description|[a-z]+Details|translation|correction|dialogue|gap|arrange|pairs|sort|writing|speaking)/.test(
        field,
      );
    const Input = long ? "textarea" : "input";
    return (
      <label className="field">
        {title}
        <Input value={value} onChange={(e) => change(e.target.value)} />
      </label>
    );
  }
  if (Array.isArray(value)) {
    const repeat = ["faq", "sections"].includes(field);
    return (
      <div className="col-span-full grid min-w-0 gap-3">
        <h3 className="h5">{title}</h3>
        {value.map((v, i) => {
          const update = (next) => change(value.map((x, n) => (n === i ? next : x)));
          if (typeof v === "string")
            return (
              <EditValue
                key={i}
                field={field}
                label={title + " " + (i + 1)}
                value={v}
                change={update}
                en={en}
              />
            );
          return (
            <details key={i} className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer font-bold wrap-anywhere">
                {i + 1} · {v.route && v.route + " · "}
                {v.title || v.prompt || v.text || v.es || v.label || v[0] || title}
              </summary>
              <div className="mt-4 grid gap-3">
                {repeat ? (
                  <>
                    {v.map((x, j) => (
                      <label className="field" key={j}>
                        {field === "faq"
                          ? j
                            ? en
                              ? "Answer"
                              : "Respuesta"
                            : en
                              ? "Question"
                              : "Pregunta"
                          : caption(j ? "copy" : "title", en)}
                        <textarea
                          value={x}
                          onChange={(e) => update(v.map((t, k) => (k === j ? e.target.value : t)))}
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      disabled={value.length < 2}
                      className="text-link justify-self-start"
                      onClick={() => change(value.filter((_, k) => k !== i))}
                    >
                      {en ? "Remove" : "Quitar"}
                    </button>
                  </>
                ) : (
                  <EditorGrid value={v} change={update} en={en} />
                )}
              </div>
            </details>
          );
        })}
        {repeat && value.length < 20 && (
          <button
            type="button"
            className="btn btn-primary-outline justify-self-start"
            onClick={() => change([...value, ["", ""]])}
          >
            {en ? "Add row" : "Añadir fila"}
          </button>
        )}
      </div>
    );
  }
  return (
    <fieldset className="col-span-full grid min-w-0 gap-3 rounded-xl border border-line p-4">
      <legend className="px-1 font-bold">{title}</legend>
      <EditorGrid value={value} change={change} en={en} />
    </fieldset>
  );
}
const fixed = new Set([
  "id",
  "type",
  "icon",
  "objective",
  "slots",
  "route",
  "topicId",
  "cover",
  "position",
  "mobilePosition",
  "left",
  "right",
  "labels",
  "cards",
]);
function EditorGrid({ value, change, en }) {
  return (
    <div className="grid min-w-0 gap-4">
      {Object.entries(value)
        .filter(([key]) => !fixed.has(key))
        .map(([key, v]) => (
          <EditValue
            key={key}
            field={key}
            en={en}
            value={v}
            change={(x) => change({ ...value, [key]: x })}
            choices={
              key === "answer" && value.options
                ? Object.fromEntries(value.options.map((o) => [o.id, o.text]))
                : undefined
            }
          />
        ))}
    </div>
  );
}
function BannerEditor({ value, member, change, en, ready, busy, diagnosticPage }) {
  const positions = en
    ? {
        auto: "Automatic",
        left: "Left",
        center: "Centre",
        right: "Right",
        top: "Top",
        bottom: "Bottom",
      }
    : {
        auto: "Automático",
        left: "Izquierda",
        center: "Centro",
        right: "Derecha",
        top: "Arriba",
        bottom: "Abajo",
      };
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[1fr_1fr]">
      <div className="grid min-w-0 gap-4">
        <p className="rounded-xl bg-tint p-4 text-sm">
          {en
            ? "Write in Spanish. Use a page path such as /practicar or {siguiente} to continue the learner’s next task."
            : "Escribe en español. Usa una ruta como /practicar o {siguiente} para continuar la próxima actividad."}
          {member &&
            (en
              ? " Use {nombre} for first name, {tema} for the current task and {siguiente} for the next step."
              : " Usa {nombre} para el nombre, {tema} para la actividad y {siguiente} para el próximo paso.")}
        </p>
        <EditorGrid value={value} change={change} en={en} />
      </div>
      <div className="grid min-w-0 gap-4 xl:sticky xl:top-4">
        <h3 className="h5">{en ? "Banner preview" : "Vista previa del banner"}</h3>
        <div className="banner-preview" lang="es" inert>
          <HomeBanner
            banner={value}
            preview
            member={member}
            person="Alex"
            next={{
              title: diagnosticPage.label,
              text: diagnosticPage.intro,
              href: "/diagnostico",
            }}
          />
        </div>
        <CoverField
          ready={ready}
          cover={value.cover}
          change={(cover) => change({ ...value, cover })}
          onBusy={busy}
        />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label={en ? "Desktop crop" : "Encuadre de escritorio"}
            choices={positions}
            value={value.position}
            onChange={(position) => change({ ...value, position })}
          />
          <SelectField
            label={en ? "Mobile crop" : "Encuadre móvil"}
            choices={positions}
            value={value.mobilePosition}
            onChange={(mobilePosition) => change({ ...value, mobilePosition })}
          />
        </div>
      </div>
    </div>
  );
}
export default function SiteEditor({ initial, version, ready, listing, diagnosticPage }) {
  const { lang, t } = useLanguage(),
    en = lang === "en",
    router = useRouter();
  const [state, set] = useState(() =>
      initial.studio
        ? { ...initial, studio: { ...initial.studio, ...coachControls(initial.studio) } }
        : initial,
    ),
    [active, select] = useState(Object.keys(initial)[0]),
    [dirty, mark] = useState([]),
    [busy, wait] = useState(false),
    [upload, uploading] = useState(false),
    [notice, note] = useState(""),
    [error, fail] = useState(""),
    [revision, setVersion] = useState(version);
  const groups = Object.keys(initial);
  const tabs = groups.length > 1;
  const banner = active === "guest" || active === "member";
  useEffect(() => {
    if (!dirty.length) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(value) {
    set((prev) => ({ ...prev, [active]: value }));
    mark((d) => (d.includes(active) ? d : [...d, active]));
    note("");
    fail("");
  }
  async function save() {
    wait(true);
    fail("");
    try {
      const saved = await request("admin/site", {
        version: revision,
        changes: Object.fromEntries(dirty.map((k) => [k, state[k]])),
      });
      setVersion(saved.version);
      mark([]);
      note(en ? "Published. Changes are live." : "Cambios publicados.");
      router.refresh();
    } catch (e) {
      fail(t(e.message));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="panel grid min-w-0 gap-6">
      {tabs && (
        <div inert={busy || upload}>
          <Tabs
            tabs={groups.map((id) => ({ id, label: caption(id, en) }))}
            activeTab={active}
            onChange={select}
          />
        </div>
      )}
      <div
        key={active}
        id={"admin-tab-panel-" + active}
        role={tabs ? "tabpanel" : undefined}
        aria-labelledby={tabs ? "admin-tab-" + active : undefined}
        className="grid min-w-0 gap-4"
        inert={busy || upload}
      >
        {active === "challenges" ? (
          <ChallengeEditor value={state.challenges} change={change} en={en} />
        ) : active === "adventures" ? (
          <AdventureEditor value={state.adventures} change={change} en={en} />
        ) : ["juniors", "classroom", "studio", "teacherEnglish"].includes(active) ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(
              {
                juniors: juniorLabels,
                studio: { ...studioLabels, ...coachLabels },
                classroom: classroomLabels,
                teacherEnglish: teacherEnglishLabels,
              }[active],
            ).map(([key, names]) => (
              <label key={key} className="field">
                {names[en ? 0 : 1]}
                <textarea
                  required
                  maxLength={["messages", "titles"].includes(key) ? 12000 : 450}
                  rows={["messages", "titles"].includes(key) ? 10 : 3}
                  value={state[active]?.[key] ?? ""}
                  onChange={(event) => change({ ...state[active], [key]: event.target.value })}
                />
              </label>
            ))}
          </div>
        ) : active === "menus" ? (
          <MenuEditor value={state.menus} change={change} en={en} />
        ) : active === "forms" ? (
          <FormsEditor value={state.forms} change={change} en={en} />
        ) : listing ? (
          <EditorGrid
            value={state.listings[listing]}
            en={en}
            change={(next) => change({ ...state.listings, [listing]: next })}
          />
        ) : banner ? (
          <BannerEditor
            value={state[active]}
            member={active === "member"}
            diagnosticPage={diagnosticPage}
            change={change}
            en={en}
            ready={ready}
            busy={uploading}
          />
        ) : Array.isArray(state[active]) ? (
          <EditValue field={active} value={state[active]} change={change} en={en} />
        ) : (
          <>
            {active === "instructions" && (
              <p className="rounded-xl bg-tint p-4 text-sm">
                {en
                  ? "The first sentence appears on the exercise card. The full text appears in the guide and during practice."
                  : "La primera frase aparece en la tarjeta del ejercicio. El texto completo se muestra en la guía y durante la práctica."}
              </p>
            )}
            <EditorGrid value={state[active]} change={change} en={en} />
          </>
        )}
      </div>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface py-4">
        <p role="status" className="text-sm text-muted">
          {notice || (dirty.length ? (en ? "Unpublished changes" : "Cambios sin publicar") : "")}
        </p>
        <button
          className="btn btn-primary"
          disabled={!dirty.length || busy || upload}
          onClick={save}
        >
          {busy ? t("Un momento…") : en ? "Publish changes" : "Publicar cambios"}
        </button>
        {error && (
          <p role="alert" className="w-full text-error">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
