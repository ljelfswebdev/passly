import { useState } from "react";
import SelectField from "@/components/ui/SelectField";
import { Field, Button, actions, panel, grid, submit, stages, useCopy } from "./Shared";

function Editor({ lead = {}, send, close }) {
  const t = useCopy();
  const [stage, setStage] = useState(lead.stage || "research");
  return (
    <form
      className={panel}
      onSubmit={submit((values) =>
        send({ ...values, stage, action: "lead", id: lead._id, version: lead.v || 0 }, close),
      )}
    >
      <h2 className="h4">{lead.name || t("Nuevo centro", "New organisation")}</h2>
      <div className={grid}>
        <Field
          label={t("Centro", "Organisation")}
          name="name"
          initial={lead.name}
          maxLength={110}
          required
        />
        <Field
          label={t("Ciudad", "City")}
          name="city"
          initial={lead.city}
          maxLength={70}
          required
        />
        <Field
          label={t("Fuente pública HTTPS", "Public HTTPS source")}
          name="url"
          type="url"
          initial={lead.url}
          required
          maxLength={500}
        />
        <SelectField
          label={t("Etapa", "Stage")}
          choices={stages(t)}
          value={stage}
          onChange={setStage}
        />
        <Field
          label={t("Próximo contacto", "Follow-up date")}
          name="next"
          type="date"
          initial={lead.next}
        />
        <Field
          label={t("Correo profesional", "Business email")}
          name="email"
          type="email"
          initial={lead.email}
          maxLength={200}
        />
      </div>
      <Field
        label={t(
          "Permiso de contacto · fecha, canal y alcance",
          "Contact permission · date, channel and scope",
        )}
        name="permission"
        initial={lead.permission}
        disabled={stage === "blocked"}
        maxLength={300}
      />
      <p className="body-small text-muted">
        {t(
          "Deja el permiso vacío si no hay autorización. Una dirección pública no equivale a un permiso. Para una baja, elige No contactar.",
          "Leave permission blank without authorisation. A public address is not permission. Choose Do not contact for opt-outs.",
        )}
      </p>
      <Field
        label={t("Notas privadas", "Private notes")}
        name="notes"
        rows={4}
        initial={lead.notes}
        maxLength={1200}
      />
      <div className={actions}>
        <Button primary>{t("Guardar centro", "Save organisation")}</Button>
        <Button onClick={close}>{t("Cancelar", "Cancel")}</Button>
      </div>
    </form>
  );
}

export default function Pipeline({ data, send, ai }) {
  const t = useCopy();
  const [stage, setStage] = useState("");
  const [q, setQ] = useState("");
  const [editor, setEditor] = useState(null);
  const [limit, setLimit] = useState(20);
  const labels = stages(t);
  const { config, leads, today } = data;
  const visible = leads.filter(
    (l) =>
      (!stage || l.stage === stage) &&
      [l.name, l.city, l.url].join(" ").toLowerCase().includes(q.toLowerCase().trim()),
  );
  return (
    <>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="h4">
            {t("Academias y colegios", "Academies and schools")} ({visible.length})
          </h2>
          <div className={actions}>
            <Button
              onClick={() => send({ action: "generate", kind: "research" })}
              disabled={!ai || !config.prospects}
            >
              {t("Buscar en", "Research in")} {config.city || t("toda España", "all of Spain")}
            </Button>
            <Button primary onClick={() => setEditor({ city: config.city })}>
              {t("Añadir centro", "Add organisation")}
            </Button>
          </div>
        </div>
        <p className="body-small text-muted">
          {t(
            "Cada dominio se guarda una vez. Verifica las fuentes de la IA antes de contactar.",
            "Each domain is saved once. Check AI sources before making contact.",
          )}
        </p>
        <div className={grid}>
          <Field
            label={t("Buscar", "Search")}
            name="search"
            type="search"
            onChange={(e) => setQ(e.target.value)}
          />
          <SelectField
            label={t("Filtrar por etapa", "Filter by stage")}
            choices={{ "": t("Todas", "All stages"), ...labels }}
            value={stage}
            onChange={setStage}
          />
        </div>
      </div>
      {editor && (
        <Editor key={editor._id || "new"} lead={editor} send={send} close={() => setEditor(null)} />
      )}
      {!visible.length && (
        <p className={panel}>
          {t("No hay centros en esta vista.", "No organisations in this view.")}
        </p>
      )}
      {visible.slice(0, limit).map((l) => (
        <article key={l._id} className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="h5 wrap-anywhere">{l.name}</h3>
              <span>
                {l.city} · {labels[l.stage]} ·{" "}
              </span>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-link">
                {t("Fuente", "Source")}
              </a>
            </div>
            <Button
              onClick={() => {
                setEditor(l);
                document.getElementById("marketing-view")?.scrollIntoView();
              }}
            >
              {t("Editar", "Edit")}
            </Button>
          </div>
          {l.notes && <p className="body-small whitespace-pre-wrap wrap-anywhere">{l.notes}</p>}
          <div className={actions}>
            {l.next && (
              <strong className={l.next <= today ? "text-secondary" : ""}>
                {t("Seguimiento", "Follow-up")} · {l.next}
              </strong>
            )}
            <span className="body-small text-muted">
              {l.permittedAt ? l.email : t("Sin permiso de envío", "No email permission")}
            </span>
            {l.permittedAt && !["closed", "blocked"].includes(l.stage) && (
              <Button
                disabled={!ai}
                onClick={() => send({ action: "generate", kind: "email", lead: l._id })}
              >
                {t("Preparar correo", "Draft email")}
              </Button>
            )}
          </div>
        </article>
      ))}
      {visible.length > limit && (
        <Button onClick={() => setLimit(limit + 20)}>{t("Ver más", "Show more")}</Button>
      )}
    </>
  );
}
