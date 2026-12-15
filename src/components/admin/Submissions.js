import SearchForm from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canRetryNotification } from "@/lib/forms";
import { store } from "@/lib/db";
import { siteFields } from "@/lib/admin/site";
import { Tag, Empty } from "../ui/Shared";
import Icon from "../ui/Icon";
import SelectField from "@/components/ui/SelectField";
import { Form } from "../account/Forms";

function Delivery({ row, en }) {
  const sent = row.delivery === "sent",
    failed = row.delivery === "failed";
  return (
    <Tag tone={sent ? "green" : failed ? "red" : "grey"}>
      {sent
        ? en
          ? "Email sent"
          : "Correo enviado"
        : failed
          ? en
            ? "Email failed"
            : "Error de envío"
          : en
            ? "Email pending"
            : "Correo pendiente"}
    </Tag>
  );
}
export default async function Submissions({ base, id, en, query }) {
  const url = base + "/envios";
  const date = (t) =>
    new Intl.DateTimeFormat(en ? "en-GB" : "es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Madrid",
    }).format(t);
  if (id) {
    const row = await store().get("submissions", id);
    if (!row) notFound();
    const props = { id, version: row.v };
    return (
      <>
        <Link className="text-link inline-flex items-center gap-2" href={url}>
          <Icon name="back" />
          {en ? "All submissions" : "Todos los envíos"}
        </Link>
        <article className="panel grid min-w-0 gap-5 wrap-anywhere">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="h4">{row.name}</h2>
            <Delivery row={row} en={en} />
          </div>
          <p className="text-sm text-muted">{date(row.created)} (Madrid)</p>
          <dl className="grid gap-4">
            {row.answers.map((a) => (
              <div key={a.id} className="grid gap-1 border-t border-line pt-4">
                <dt className="text-sm font-bold text-muted">{a.label}</dt>
                <dd className="whitespace-pre-wrap">
                  {a.type === "email" && a.value ? (
                    <a
                      className="text-link"
                      href={"mailto:" + encodeURIComponent(a.value).replace("%40", "@")}
                    >
                      {a.value}
                    </a>
                  ) : typeof a.value === "boolean" ? (
                    a.value ? (
                      en ? (
                        "Yes"
                      ) : (
                        "Sí"
                      )
                    ) : (
                      "No"
                    )
                  ) : (
                    a.value || "—"
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="rounded-xl bg-background p-4 text-sm text-muted">{row.notice}</p>
          <div className="flex flex-wrap gap-3">
            <Form
              label={
                row.read
                  ? en
                    ? "Mark unread"
                    : "Marcar como no leído"
                  : en
                    ? "Mark read"
                    : "Marcar como leído"
              }
              path="admin/submission"
              data={{ ...props, action: row.read ? "unread" : "read" }}
              reload
            />
            {canRetryNotification(row) && (
              <Form
                path="admin/submission"
                label={en ? "Retry notification" : "Reintentar aviso"}
                variant="outline"
                data={{ ...props, action: "retry" }}
                reload
              />
            )}
          </div>
        </article>
      </>
    );
  }
  const { forms } = await siteFields();
  const filter = {};
  if (query.form && typeof query.form === "string") filter.formId = query.form;
  if (query.status === "new") filter.read = false;
  if (query.status === "failed") filter.delivery = "failed";
  const pageSize = 25;
  const page = Math.max(1, Math.min(1000000, parseInt(query.page, 10) || 1));
  const rows = await store().list(
    "submissions",
    filter,
    "created",
    pageSize + 1,
    undefined,
    (page - 1) * pageSize,
  );
  const href = (n) =>
    url +
    "?" +
    new URLSearchParams({ form: query.form || "", status: query.status || "", page: String(n) });
  return (
    <>
      <SearchForm
        action={url}
        key={href(1)}
        className="panel grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <SelectField
          label={en ? "Form" : "Formulario"}
          name="form"
          choices={{
            "": en ? "All forms" : "Todos",
            ...Object.fromEntries(forms.items.map((f) => [f.id, f.name])),
          }}
          defaultValue={query.form || ""}
        />
        <SelectField
          label={en ? "Status" : "Estado"}
          name="status"
          choices={{
            "": en ? "All" : "Todos",
            new: en ? "Unread" : "Sin leer",
            failed: en ? "Email failed" : "Error de envío",
          }}
          defaultValue={query.status || ""}
        />
        <button className="btn btn-primary">{en ? "Filter" : "Filtrar"}</button>
      </SearchForm>
      {!rows.length && <Empty title={en ? "No submissions yet" : "No hay envíos"} />}
      {rows.slice(0, pageSize).map((row) => (
        <Link
          key={row._id}
          href={url + "/" + row._id}
          className="panel grid min-w-0 gap-3 hover:border-secondary"
        >
          <div className="flex flex-wrap items-center gap-2">
            {!row.read && <Tag>{en ? "New" : "Nuevo"}</Tag>}
            <strong>{row.name}</strong>
            <Delivery row={row} en={en} />
          </div>
          <span className="truncate">
            {row.answers.find((a) => a.type === "email")?.value} · {date(row.created)} (Madrid)
          </span>
          <p className="line-clamp-2 text-sm text-muted wrap-anywhere">
            {row.answers.find((a) => a.type === "textarea")?.value}
          </p>
        </Link>
      ))}
      <div className="flex gap-4">
        {page > 1 && (
          <Link className="text-link" href={href(page - 1)}>
            {en ? "Previous" : "Anterior"}
          </Link>
        )}
        {rows.length > pageSize && (
          <Link className="text-link" href={href(page + 1)}>
            {en ? "Next" : "Siguiente"}
          </Link>
        )}
      </div>
    </>
  );
}
