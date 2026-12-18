import { useState } from "react";
import SelectField from "@/components/ui/SelectField";
import { Button, Field, actions, grid, panel, submit, useCopy } from "./Shared";

export function WeeklyPlan({ data }) {
  const t = useCopy();
  const { config: c, today, week, drafts } = data;
  const follow = t("Seguimiento", "Follow-up");
  const research = t("Centros", "Organisations");
  const dayNames = [
    t("Lunes", "Monday"),
    t("Martes", "Tuesday"),
    t("Miércoles", "Wednesday"),
    t("Jueves", "Thursday"),
    t("Viernes", "Friday"),
    t("Sábado", "Saturday"),
    t("Domingo", "Sunday"),
  ];
  const other = [
    [c.prospects && research, follow],
    [c.prospects && t("Descubrir perfiles", "Profile discovery")],
    [c.articles && "Blog"],
    [c.expansion && c.prospects && research, follow],
    [c.articles > 1 && "Blog", t("Informe", "Report")],
    [],
    [],
  ];
  return (
    <div className="grid min-w-0 gap-3">
      <h2 className="h4">{t("Calendario semanal", "Weekly schedule")}</h2>
      <p className="body-small text-muted">
        {t(
          "Un borrador de Instagram al día a partir de las 07:00 UTC. Fechas de Madrid. La ciudad inspira el contenido para toda España. Tú revisas y publicas cada pieza.",
          "One Instagram draft daily from 07:00 UTC. Dates follow Madrid time. Each city inspires content for all Spain. You review and publish each post.",
        )}
      </p>
      {week.map((slot, i) => {
        const current = slot.day === today;
        const saved = drafts.find((row) => row.scheduled?.day === slot.day);
        const item = saved?.scheduled || slot;
        const extras = other[i].filter(Boolean);
        return (
          <div
            key={slot.day}
            className={
              "grid min-w-0 gap-1 rounded-xl px-3 py-3 " +
              (current ? "bg-navy text-white" : "bg-tint")
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
              <strong>
                {dayNames[i]} · {slot.day.slice(8)}/{slot.day.slice(5, 7)}
                {current && t(" · Hoy", " · Today")}
              </strong>
              <span className="font-bold">
                {item.design === "reel" ? "Reel" : t("Carrusel", "Carousel")}
              </span>
            </div>
            <p className="wrap-anywhere text-sm">
              {item.focus} · {t(item.es, item.en)}
            </p>
            <span className="text-xs">
              {[item.city, item.region !== item.city && item.region, ...extras]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {saved && (
              <strong className="text-xs">
                {saved.state === "posted"
                  ? t("Publicado", "Published")
                  : saved.state === "approved"
                    ? t("Aprobado", "Approved")
                    : t("Ver en Campañas", "See Campaigns")}
              </strong>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Copy({ value, label }) {
  const t = useCopy();
  const [status, setStatus] = useState("");
  return (
    <Button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setStatus(t("Copiado", "Copied"));
        } catch {
          setStatus(t("Copia el texto manualmente", "Copy manually"));
        }
      }}
    >
      {status || label}
    </Button>
  );
}

function Review({ doc, group, send }) {
  const t = useCopy();
  const copy = doc.pitch || doc.body;
  const [edit, setEdit] = useState(false);
  const decide = (decision, body) =>
    send({ action: "reviewGrowth", group, id: doc._id, version: doc.v, decision, body });
  return (
    <div className="grid min-w-0 gap-3">
      {doc.summary && (
        <div lang="en" className="grid gap-1 rounded-xl bg-tint p-3">
          <strong>English summary</strong>
          <p className="wrap-anywhere">{doc.summary}</p>
        </div>
      )}
      {edit ? (
        <form className="grid min-w-0 gap-2" onSubmit={submit(({ body }) => decide("edit", body))}>
          <Field
            name="body"
            label={t("Texto en español", "Spanish copy")}
            initial={copy}
            required
            rows={4}
            maxLength={800}
          />
          <div className={actions}>
            <Button primary>{t("Guardar borrador", "Save draft")}</Button>
            <Button onClick={() => setEdit(false)}>{t("Cancelar", "Cancel")}</Button>
          </div>
        </form>
      ) : (
        <>
          {copy && (
            <p lang="es" className="whitespace-pre-wrap wrap-anywhere">
              {copy}
            </p>
          )}
          <div className={actions}>
            {copy &&
              (doc.approved ? (
                <Copy label={t("Copiar texto aprobado", "Copy approved text")} value={copy} />
              ) : (
                <Button primary onClick={() => decide("approve")}>
                  {t("Aprobar texto", "Approve copy")}
                </Button>
              ))}
            <Button onClick={() => setEdit(true)}>
              {copy ? t("Editar", "Edit") : t("Escribir respuesta", "Write reply")}
            </Button>
            {group === "comments" && (
              <Button onClick={() => decide("close")}>
                {t("Cerrar consulta", "Close enquiry")}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Profiles({ data, send, ai }) {
  const t = useCopy();
  const [stage, setStage] = useState("");
  const [adding, setAdding] = useState(false);
  const categories = {
    academy: t("Academia", "Academy"),
    teacher: t("Docente", "Teacher"),
    creator: t("Creador educativo", "Education creator"),
  };
  const stages = {
    review: t("Por revisar", "To review"),
    shortlist: t("Preselección", "Shortlist"),
    followed: t("Seguido manualmente", "Followed manually"),
    skip: t("Descartado", "Dismissed"),
  };
  const rows = data.profiles.filter((row) => (stage ? row.stage === stage : row.stage !== "skip"));
  return (
    <>
      <div className={panel}>
        <h2 className="h4">{t("Perfiles y colaboraciones", "Accounts and collaborations")}</h2>
        <p>
          {t(
            "Los martes se buscan hasta tres perfiles profesionales públicos con enlace verificado en los resultados. Revisa la cuenta antes de seguirla. Los estados solo cambian tu lista. No hay seguimientos ni mensajes automáticos.",
            "Tuesday searches look for up to three public professional profiles with links in the search results. Check each account before following it. Status changes only update your list. No automatic follows or messages.",
          )}
        </p>
        <div className={actions}>
          <Button
            primary
            disabled={!ai || !data.config.prospects}
            onClick={() => send({ action: "generate", kind: "profiles" })}
          >
            {t("Buscar perfiles", "Find profiles")}
          </Button>
          <Button onClick={() => setAdding(!adding)}>
            {adding ? t("Cancelar", "Cancel") : t("Añadir perfil", "Add profile")}
          </Button>
        </div>
        {adding && (
          <form
            className="grid min-w-0 gap-3"
            onSubmit={submit((values) =>
              send({ ...values, action: "profile" }, () => {
                setAdding(false);
                setStage("");
              }),
            )}
          >
            <div className={grid}>
              <Field
                name="url"
                label={t("Perfil profesional", "Professional profile")}
                type="url"
                placeholder="https://www.instagram.com/..."
                maxLength={250}
                required
              />
              <SelectField
                name="category"
                choices={categories}
                label={t("Tipo de cuenta", "Account type")}
                defaultValue="academy"
              />
              <Field name="city" label={t("Municipio", "Town or city")} maxLength={70} required />
              <Field name="notes" label={t("Notas privadas", "Private notes")} maxLength={300} />
            </div>
            <div>
              <Button primary>{t("Guardar perfil", "Save profile")}</Button>
            </div>
          </form>
        )}
        <SelectField
          choices={{ "": t("Todos los activos", "All active"), ...stages }}
          label={t("Filtrar perfiles", "Filter accounts")}
          value={stage}
          onChange={setStage}
        />
      </div>
      {!rows.length && (
        <p className={panel}>{t("Sin perfiles en esta vista.", "No accounts in this view.")}</p>
      )}
      {rows.map((doc) => (
        <article key={doc._id + ":" + doc.v} className={panel}>
          <div className={grid}>
            <div className="grid min-w-0 gap-1">
              <a
                className="text-link wrap-anywhere font-bold"
                href={doc.url}
                target="_blank"
                rel="noreferrer"
              >
                @{doc.handle} ↗
              </a>
              <p className="body-small">
                {doc.city} · {categories[doc.category]}
              </p>
              <p className="wrap-anywhere">{doc.notes}</p>
            </div>
            <SelectField
              label={t("Estado del perfil", "Account status")}
              choices={stages}
              value={doc.stage}
              onChange={(value) =>
                send({ action: "profile", id: doc._id, version: doc.v, stage: value })
              }
            />
          </div>
          {doc.stage !== "skip" &&
            (doc.pitch ? (
              <Review doc={doc} group="profiles" send={send} />
            ) : (
              <div>
                <Button
                  disabled={!ai}
                  onClick={() =>
                    send({ action: "generate", kind: "pitch", id: doc._id, version: doc.v })
                  }
                >
                  {t("Preparar colaboración", "Draft collaboration pitch")}
                </Button>
              </div>
            ))}
        </article>
      ))}
    </>
  );
}

function ReplyForm({ doc, ai, send }) {
  const t = useCopy();
  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={submit(({ brief }) =>
        send({ action: "generate", kind: "reply", comment: doc?._id, brief }),
      )}
    >
      <Field
        name="brief"
        label={t(
          "Consulta anonimizada · sin nombres, teléfonos ni correos",
          "Anonymised enquiry · remove names, phone numbers and emails",
        )}
        initial={doc?.question}
        maxLength={450}
        required
      />
      <div>
        <Button primary disabled={!ai}>
          {t("Preparar respuesta en español", "Draft Spanish reply")}
        </Button>
      </div>
    </form>
  );
}

function Replies(props) {
  const t = useCopy();
  return (
    <>
      <div className={panel}>
        <h2 className="h4">{t("Comentarios y consultas", "Comments and enquiries")}</h2>
        <p>
          {t(
            "Con Instagram conectado se revisan los comentarios recientes y se prepara una respuesta diaria para consultas sencillas reconocidas. Para mensajes privados, resume la consulta sin datos personales. Revisa el texto antes de copiarlo en Instagram.",
            "With Instagram connected, Passly checks recent comments and drafts up to one reply daily for recognised questions. For private messages, summarise the enquiry without personal details. Review the text before copying it into Instagram.",
          )}
        </p>
        <ReplyForm {...props} />
      </div>
      {props.data.comments.map((doc) => (
        <article className={panel} key={doc._id + ":" + doc.v}>
          <strong className="wrap-anywhere">{doc.title || t("Consulta", "Enquiry")}</strong>
          {doc.body ? (
            <p className="wrap-anywhere">{doc.question}</p>
          ) : (
            <ReplyForm {...props} doc={doc} />
          )}
          <Review {...props} doc={doc} group="comments" />
        </article>
      ))}
    </>
  );
}

function Performance({ data, send }) {
  const t = useCopy();
  const { growth: g, config, ready } = data;
  const total = (field) => g.traffic.reduce((sum, row) => sum + row[field], 0);
  const published = data.drafts.filter((d) => d.kind === "social" && d.publishedId);
  const [code, setCode] = useState("bio");
  const url = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "") + "/ig/" + code;
  const stats = g.traffic.find((row) => row.code === code);
  return (
    <>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h4">{t("Rendimiento orgánico", "Organic performance")}</h2>
          <Button
            disabled={!config.enabled || !ready.instagram}
            onClick={() => send({ action: "syncInstagram" })}
          >
            {t("Actualizar Instagram", "Sync Instagram")}
          </Button>
        </div>
        <p className="body-small text-muted">
          {ready.instagram
            ? t(
                "Se revisan las 12 últimas publicaciones de Passly y hasta 10 comentarios por publicación.",
                "Checks the last 12 posts published through Passly and up to 10 comments per post.",
              )
            : t(
                "Instagram sin conectar. Los seguidores, comentarios y estadísticas necesitan acceso a la cuenta profesional.",
                "Instagram disconnected. Follower counts, comments and insights need access to the professional account.",
              )}
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [t("Seguidores", "Followers"), g.followers ?? "—"],
            [t("Visitas al enlace", "Link visits"), total("hits")],
            [t("Registros", "Signups"), total("signups")],
            [t("Clientes de pago", "Paying customers"), total("buyers")],
          ].map(([name, value]) => (
            <div className="grid gap-1 rounded-xl bg-tint p-3" key={name}>
              <span className="text-sm">{name}</span>
              <strong className="text-2xl">{value}</strong>
            </div>
          ))}
        </div>
        {g.asOf && (
          <p>
            {g.asOf}
            {g.change !== null &&
              " · " +
                (g.change > 0 ? "+" : "") +
                g.change +
                " " +
                t("desde", "since") +
                " " +
                g.since}
          </p>
        )}
      </div>
      <div className={panel}>
        <h3 className="h5">{t("Enlaces de registro", "Registration links")}</h3>
        <p>
          {t(
            "Usa este enlace en la biografía o en una historia. Solo se cuentan visitas y registros directos con marketing activo. Las visitas pueden repetirse. Las compras se cuentan por cliente con cobro real.",
            "Put this link in your bio or a Story. Visits and direct signups are counted while marketing is active. Repeat visits count. Buyers are distinct signups with a live payment.",
          )}
        </p>
        <SelectField
          label={t("Origen del enlace", "Link source")}
          choices={{
            bio: t("Biografía de Instagram", "Instagram bio"),
            ...Object.fromEntries(published.map((d) => [d._id, d.title])),
          }}
          value={code}
          onChange={setCode}
        />
        <div className={actions}>
          <code className="wrap-anywhere">{url}</code>
          <Copy key={code} value={url} label={t("Copiar enlace", "Copy link")} />
        </div>
        <p>
          {stats?.hits || 0} {t("visitas", "visits")} · {stats?.signups || 0}{" "}
          {t("registros", "signups")} · {stats?.buyers || 0} {t("clientes de pago", "buyers")}
        </p>
      </div>
      <div className={panel}>
        <h3 className="h5">{t("Qué repetir", "What to repeat")}</h3>
        {g.best ? (
          <p className="wrap-anywhere">
            {t("Referencia para los siguientes borradores", "Reference for upcoming drafts")} ·{" "}
            {g.best.title} · {g.best.focus}
          </p>
        ) : (
          <p>
            {t(
              "Aún no hay un resultado destacado. Se priorizan clientes de pago, registros y, a partir de 50 cuentas alcanzadas, la proporción de guardados y compartidos.",
              "No leading post yet. Future drafts prioritise buyers, then signups, then saves and shares per account reached once reach hits 50.",
            )}
          </p>
        )}
        {g.ranked.map((item) => (
          <div key={item._id} className="grid min-w-0 gap-2 border-t border-line pt-3">
            <strong className="wrap-anywhere">
              {item.title} · {item.focus}
            </strong>
            <p className="body-small">
              {item.views ?? "—"} {t("visualizaciones", "views")} · {item.reach ?? "—"}{" "}
              {t("alcance", "reach")} · {item.saved ?? "—"} {t("guardados", "saves")} ·{" "}
              {item.shares ?? "—"} {t("compartidos", "shares")}
            </p>
            <p className="body-small">
              {item.hits} {t("visitas", "visits")} · {item.signups} {t("registros", "signups")} ·{" "}
              {item.buyers} {t("compradores", "buyers")}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}

export default function Growth(props) {
  const t = useCopy();
  const [view, setView] = useState("calendar");
  const tabs = {
    calendar: t("Calendario", "Calendar"),
    profiles: t("Perfiles", "Accounts"),
    replies: t("Respuestas", "Replies") + " · " + props.data.comments.length,
    results: t("Resultados", "Results"),
  };
  return (
    <>
      <div className={panel}>
        <h2 className="h4">{t("Crecimiento en Instagram", "Instagram Growth")}</h2>
        <p>
          {t(
            "Solo orgánico · Sin anuncios · Aprobación individual",
            "Organic only · No ads · Individual approval",
          )}
        </p>
        <div className={actions}>
          {Object.entries(tabs).map(([key, label]) => (
            <Button key={key} primary={view === key} onClick={() => setView(key)}>
              {label}
            </Button>
          ))}
        </div>
      </div>
      {view === "calendar" && (
        <div className={panel}>
          <WeeklyPlan data={props.data} />
          <p className="body-small text-muted">
            {t(
              "Para probar un reel con personas que no te siguen, descarga el vídeo aprobado y usa la opción de prueba en Instagram si aparece en tu cuenta. No lo publiques dos veces.",
              "To test a Reel with non-followers, download the approved video and use Trial in Instagram if your account offers it. Avoid publishing the same post twice.",
            )}
          </p>
          <div>
            <Button primary onClick={props.campaigns}>
              {t("Revisar campañas", "Review campaigns")}
            </Button>
          </div>
        </div>
      )}
      {view === "profiles" && <Profiles {...props} />}
      {view === "replies" && <Replies {...props} />}
      {view === "results" && <Performance {...props} />}
    </>
  );
}
