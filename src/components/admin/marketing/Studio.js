import { useState } from "react";
import InstagramPreview from "./InstagramPreview";
import Link from "next/link";
import SelectField from "@/components/ui/SelectField";
import { Field, Button, actions, panel, grid, submit, kinds, useCopy } from "./Shared";

function Composer({ data, send, ai, close, doc = {} }) {
  const t = useCopy();
  const [kind, setKind] = useState(doc.kind || "social");
  const [design, setDesign] = useState(doc.design || "");
  const leads = data.leads.filter((l) => l.permittedAt && !["closed", "blocked"].includes(l.stage));
  const [lead, setLead] = useState(doc.lead || "");
  const invalid = kind === "email" && !leads.some((l) => l._id === lead);
  return (
    <div className={panel}>
      <h2 className="h4">
        {doc._id ? t("Editar borrador", "Edit draft") : t("Crear borrador", "Create draft")}
      </h2>
      <div className={grid}>
        <SelectField
          label={t("Formato", "Format")}
          choices={kinds(t)}
          value={kind}
          onChange={setKind}
          disabled={Boolean(doc._id)}
        />
        {kind === "email" && (
          <SelectField
            label={t("Destinatario autorizado", "Permitted recipient")}
            choices={{
              "": t("Elige un centro", "Choose an organisation"),
              ...Object.fromEntries(leads.map((l) => [l._id, l.name + " · " + l.email])),
            }}
            value={lead}
            onChange={setLead}
          />
        )}
      </div>
      {invalid && (
        <p>
          {t(
            "Registra el permiso en Centros para poder elegir el destinatario.",
            "Record permission in Organisations before choosing a recipient.",
          )}
        </p>
      )}
      {kind === "template" && (
        <p className="body-small text-muted">
          {t(
            "Aprueba la plantilla para preparar copias individuales. Cada correo se revisa por separado.",
            "Approve this template to create individual copies. Review each email separately.",
          )}
        </p>
      )}
      {!doc._id && kind !== "template" && !doc.template && (
        <form
          className="grid gap-3"
          onSubmit={submit(({ brief }) => send({ action: "generate", kind, brief, lead }, close))}
        >
          <Field
            label={t(
              "Indicaciones para la IA · sin datos personales",
              "AI instructions · avoid personal data",
            )}
            name="brief"
            maxLength={450}
          />
          <div className={actions}>
            <Button primary disabled={!ai || invalid}>
              {kind === "social"
                ? t("Generar según la rotación", "Generate next in rotation")
                : t("Generar en español", "Generate in Spanish")}
            </Button>
            {kind === "social" && (
              <button
                type="button"
                className="btn btn-small btn-primary-outline"
                disabled={!ai}
                onClick={(event) => {
                  const brief = new FormData(event.currentTarget.form).get("brief");
                  send({ action: "generate", kind, brief, design: "reel" }, close);
                }}
              >
                {t("Generar reel en español", "Generate Spanish Reel")}
              </button>
            )}
          </div>
        </form>
      )}
      <form
        className="grid gap-3 border-t border-line pt-4"
        onSubmit={submit((values) =>
          send({ ...values, kind, lead, action: "draft", id: doc._id, version: doc.v || 0 }, close),
        )}
      >
        {kind === "social" && (
          <SelectField
            label={t("Diseño de Instagram", "Instagram design")}
            name="design"
            choices={{
              "": t("Imagen única", "Single image"),
              quiz: t("Test de tres opciones", "Three-choice quiz"),
              reel: t("Reel · test animado", "Reel · animated quiz"),
              fix: t("Caza el error", "Spot the mistake"),
              robot: t("Adivinanza · robot", "Picture riddle · robot"),
              moon: t("Adivinanza · luna", "Picture riddle · moon"),
              rocket: t("Adivinanza · cohete", "Picture riddle · rocket"),
            }}
            value={design}
            onChange={setDesign}
          />
        )}
        <Field
          label={t("Título o asunto", "Title or subject")}
          name="title"
          initial={doc.title}
          maxLength={kind === "social" ? (design ? 40 : 70) : 140}
          required
        />
        {kind === "social" && (
          <Field
            name="card"
            initial={doc.card}
            label={
              design === "reel"
                ? t("Frase con un hueco ___", "Sentence with one blank ___")
                : t("Texto de la imagen", "Text on image")
            }
            maxLength={design ? 90 : 160}
            required={Boolean(design)}
          />
        )}
        {kind === "social" && design && (
          <>
            <Field
              name="focus"
              initial={doc.focus}
              label={t("Nivel o examen", "Level or exam")}
              maxLength={24}
            />
            {(design === "quiz" || design === "reel") &&
              ["a", "b", "c"].map((name, i) => (
                <Field
                  key={name}
                  name={name}
                  initial={doc.options?.[i]}
                  label={t("Opción ", "Choice ") + name.toUpperCase()}
                  maxLength={22}
                  required
                />
              ))}
            <Field
              name="answer"
              initial={doc.answer}
              label={
                design === "quiz" || design === "reel"
                  ? t("Respuesta · copia la opción correcta", "Answer · copy the correct option")
                  : t("Respuesta", "Answer")
              }
              maxLength={80}
              required
            />
            <Field
              name="explanation"
              initial={doc.explanation}
              label={t("Explicación en español", "Spanish explanation")}
              maxLength={155}
              required
            />
          </>
        )}
        <Field
          label={
            kind === "social"
              ? t("Pie de foto · hasta 5 hashtags", "Caption · up to 5 hashtags")
              : t("Texto", "Body")
          }
          name="body"
          initial={doc.body}
          rows={8}
          maxLength={kind === "social" ? 2200 : 12000}
          required
        />
        <div className={actions}>
          <Button primary disabled={invalid}>
            {t("Guardar borrador", "Save draft")}
          </Button>
          <Button onClick={close}>{t("Cancelar", "Cancel")}</Button>
        </div>
      </form>
    </div>
  );
}

function Draft({ doc, data, base, send, edit, reuse }) {
  const t = useCopy();
  const state = {
    draft: t("Por revisar", "Needs review"),
    approved: t("Aprobado", "Approved"),
    blog: t("En el blog", "In blog editor"),
    sent: t("Enviado", "Sent"),
    sending: t("En proceso · comprueba el proveedor", "In progress · check provider"),
    posting: t("Enviando a Instagram", "Posting to Instagram"),
    posted: t("Publicado en Instagram", "Published on Instagram"),
    uncertain: t("Envío sin confirmar · comprueba el proveedor", "Unconfirmed · check provider"),
  };
  const [confirm, setConfirm] = useState(false);
  const [copy, setCopy] = useState("");
  const lead = data.leads.find((l) => l._id === doc.lead);
  const stale = doc.kind === "email" && (!lead || lead.v !== doc.leadVersion);
  const approved = doc.state === "approved";
  const command = (action, extra = {}) => send({ action, id: doc._id, version: doc.v, ...extra });
  return (
    <article className={panel}>
      <p className="body-small font-bold text-secondary">
        {doc.design === "reel" ? "Instagram Reel" : kinds(t)[doc.kind]} · {state[doc.state]} ·{" "}
        {doc.originals
          ? t("Original guardado", "Saved original")
          : doc.source === "OpenAI"
            ? "OpenAI"
            : t("Manual", "Manual")}
        {doc.focus && " · " + doc.focus}
      </p>
      {doc.scheduled && (
        <p className="body-small">
          {doc.scheduled.day} · {t(doc.scheduled.es, doc.scheduled.en)} · {doc.scheduled.city}
        </p>
      )}
      <h3 className="h5 wrap-anywhere">{doc.title}</h3>
      {doc.summary && (
        <div lang="en" className="grid gap-1 rounded-xl bg-tint p-4">
          <strong>English summary</strong>
          <p className="wrap-anywhere">{doc.summary}</p>
        </div>
      )}
      {doc.kind === "social" && <InstagramPreview doc={doc} />}
      {lead && (
        <strong className="wrap-anywhere">
          {lead.name} · {lead.email}
        </strong>
      )}
      {doc.kind !== "social" && (
        <details>
          <summary className="cursor-pointer font-semibold">
            {t("Leer texto completo", "Read full text")}
          </summary>
          <p className="mt-3 whitespace-pre-wrap wrap-anywhere">{doc.body}</p>
        </details>
      )}
      {stale && ["approved", "draft"].includes(doc.state) && (
        <p>
          {t(
            "El contacto cambió. Edita y guarda de nuevo.",
            "Contact changed. Edit and save again.",
          )}
        </p>
      )}
      <div className={actions}>
        {doc.state === "draft" && (
          <Button primary onClick={() => command("approve")} disabled={stale}>
            {t("Aprobar", "Approve")}
          </Button>
        )}
        {["draft", "approved"].includes(doc.state) && (
          <Button onClick={edit}>{t("Editar", "Edit")}</Button>
        )}
        {approved && doc.kind === "article" && (
          <Button primary onClick={() => command("blog")}>
            {t("Pasar a borradores del blog", "Move to blog drafts")}
          </Button>
        )}
        {approved && doc.kind === "template" && (
          <Button primary onClick={reuse}>
            {t("Usar plantilla", "Use template")}
          </Button>
        )}
        {doc.post && (
          <Link className="text-link" href={base + "/blog/" + doc.post}>
            {t("Editar y programar", "Edit and schedule")}
          </Link>
        )}
        {approved && doc.kind === "social" && (
          <Button
            primary
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(doc.body);
                setCopy(t("Copiado", "Copied"));
              } catch {
                setCopy(t("Copia el texto manualmente.", "Copy manually."));
              }
            }}
          >
            {copy || t("Copiar para publicar", "Copy to publish")}
          </Button>
        )}
        {approved && doc.kind === "email" && (
          <Button
            primary
            disabled={!data.config.enabled || stale}
            onClick={() => setConfirm(!confirm)}
          >
            {t("Revisar envío", "Review delivery")}
          </Button>
        )}
        {approved && doc.kind === "social" && (
          <Button
            disabled={!data.ready.instagram || !data.config.enabled}
            onClick={() => setConfirm(!confirm)}
          >
            {data.ready.instagram
              ? t("Revisar publicación", "Review Instagram post")
              : t("Instagram sin conectar", "Instagram disconnected")}
          </Button>
        )}
        {!["sending", "posting"].includes(doc.state) && (
          <Button onClick={() => command("archive")}>{t("Archivar", "Archive")}</Button>
        )}
      </div>
      {confirm &&
        doc.kind === "social" &&
        approved &&
        data.config.enabled &&
        data.ready.instagram && (
          <div className="grid gap-2 rounded-xl bg-tint p-4">
            <p>
              {doc.design === "reel"
                ? t(
                    "Se publicarán el vídeo y el pie de foto en la cuenta conectada.",
                    "The video and caption will be public on the connected account.",
                  )
                : t(
                    "Las imágenes y el pie de foto se harán públicos en la cuenta conectada.",
                    "The artwork and caption will be public on the connected account.",
                  )}
            </p>
            <Button primary onClick={() => command("instagram", { confirmed: true })}>
              {t("Publicar ahora en Instagram", "Publish on Instagram now")}
            </Button>
          </div>
        )}
      {confirm && doc.kind === "email" && !stale && approved && data.config.enabled && (
        <div className="grid gap-3 rounded-xl bg-tint p-4">
          <p className="whitespace-pre-wrap wrap-anywhere">{doc.body}</p>
          <p>Para no recibir más mensajes, responde BAJA.</p>
          <p className="body-small">
            {t(
              "Confirma el permiso y la identidad del remitente. Gestiona las bajas en Centros.",
              "Confirm permission and sender identity. Record opt-outs in Organisations.",
            )}{" "}
            {lead.permission}
          </p>
          {data.ready.mail ? (
            <Button
              primary
              onClick={() => command("send", { recipient: lead.email, confirmed: true })}
            >
              {t("Enviar ahora a", "Send now to")} {lead.email}
            </Button>
          ) : (
            <Button
              primary
              onClick={() => command("compose", { recipient: lead.email, confirmed: true })}
            >
              {t("Abrir borrador en mi correo", "Open draft in my email app")}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export default function Studio(props) {
  const { data } = props;
  const t = useCopy();
  const [editor, setEditor] = useState(null);
  const [kind, setKind] = useState("");
  const [limit, setLimit] = useState(15);
  const list = data.drafts.filter((d) => !kind || d.kind === kind);
  return (
    <>
      <div className={panel}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SelectField
            label={t("Cola de revisión", "Review queue")}
            choices={{ "": t("Todos los formatos", "All formats"), ...kinds(t) }}
            value={kind}
            onChange={setKind}
          />
          <Button primary onClick={() => setEditor({})}>
            {t("Nuevo borrador", "New draft")}
          </Button>
        </div>
        <p className="body-small text-muted">
          {t(
            "Aprobar no envía ni publica. Al editar, se vuelve a solicitar la aprobación.",
            "Approval leaves delivery and publishing to you. Edits require fresh approval.",
          )}
        </p>
        {!data.ready.mail && (
          <p className="body-small">
            {t(
              "Sin remitente de producción, abre el borrador aprobado en tu aplicación de correo y envíalo allí.",
              "Until a production sender is configured, open the approved draft in your email app and send it there.",
            )}
          </p>
        )}
      </div>
      {editor && (
        <Composer
          {...props}
          key={editor._id || editor.template || "new"}
          doc={editor}
          close={() => {
            setEditor(null);
            setKind("");
          }}
        />
      )}
      {!list.length && (
        <p className={panel}>{t("No hay borradores en esta vista.", "No drafts in this view.")}</p>
      )}
      {list.slice(0, limit).map((doc) => (
        <Draft
          key={doc._id + doc.v}
          doc={doc}
          {...props}
          reuse={() => {
            setEditor({ kind: "email", title: doc.title, body: doc.body, template: doc._id });
            document.getElementById("marketing-view")?.scrollIntoView();
          }}
          edit={() => {
            setEditor(doc);
            document.getElementById("marketing-view")?.scrollIntoView();
          }}
        />
      ))}
      {list.length > limit && (
        <Button onClick={() => setLimit(limit + 15)}>{t("Ver más", "Show more")}</Button>
      )}
    </>
  );
}
