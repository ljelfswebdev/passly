import SearchForm from "next/form";
import { notFound } from "next/navigation";
import Link from "next/link";
import { adminText, choicesIn } from "@/lib/admin/messages";
import { can } from "@/lib/admin/definitions";
import { cloudReady } from "@/lib/admin/media";
import { blogIndex, getDraft } from "@/lib/blog/posts";
import { articleDate, categories, status, matches } from "@/lib/blog/shared";
import { requestTime } from "@/lib/clock";
import { Action, Tag } from "../ui/Shared";
import SelectField from "@/components/ui/SelectField";
import Cover from "../blog/Cover";
import BlogEditor from "./BlogEditor";

const labels = {
  draft: "Borrador",
  published: "Publicado",
  scheduled: "Programado",
  archived: "Archivado",
};

export default async function Blog({ user, base, id, query, lang }) {
  const t = adminText(lang);
  const now = requestTime();
  const href = base + "/blog";
  const publish = can(user, "review");
  if (id) {
    const post = id === "new" ? null : await getDraft(user, id);
    if (id !== "new" && !post) notFound();
    const current = post ? status(post, now) : "draft";
    return (
      <BlogEditor
        key={(post?._id || "new") + ":" + post?.v}
        initial={post}
        base={href}
        canPublish={publish}
        canUpload={can(user, "settings") && cloudReady()}
        current={current}
        statusLabel={t(labels[current])}
      />
    );
  }
  const posts = await blogIndex(user);
  const q = String(query.q || "")
    .trim()
    .slice(0, 100);
  const state = Object.hasOwn(labels, query.estado) ? query.estado : "";
  const items = posts.filter((p) => (!state || state === status(p, now)) && matches(p, q));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">
          {t("Artículos")} · {items.length}
        </p>
        <Action href={href + "/new"} variant="blue">
          {t("Nuevo artículo")}
        </Action>
      </div>
      <SearchForm
        key={JSON.stringify([q, state])}
        className="panel flex flex-wrap items-end gap-3 p-4 [&>.field]:flex-[1_1_180px]"
        action={href}
      >
        <label className="field">
          {t("Buscar")}
          <input type="search" name="q" defaultValue={q} maxLength={100} className="leading-6" />
        </label>
        <SelectField
          label={t("Estado")}
          choices={{ "": t("Todos"), ...choicesIn(t, labels) }}
          name="estado"
          defaultValue={state}
        />
        <button className="btn btn-primary">{t("Filtrar")}</button>
        {q || state ? (
          <Link href={href} className="text-link py-3">
            {t("Quitar filtros")}
          </Link>
        ) : null}
      </SearchForm>
      <div className="panel grid divide-y divide-line !px-5 !py-0">
        {items.length === 0 && <p className="py-6">{t("No hay artículos con estos filtros.")}</p>}
        {items.map((p) => {
          const active = status(p, now);
          return (
            <Link
              key={p._id}
              href={href + "/" + p._id}
              className="group grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-5 sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
            >
              <div className="aspect-[5/3] overflow-hidden rounded-lg">
                <Cover post={p} />
              </div>
              <div className="grid gap-1">
                <h2
                  className="text-base font-bold tracking-tight text-balance group-hover:text-secondary"
                  lang="es"
                >
                  {p.title}
                </h2>
                <span className="text-sm text-muted">
                  {t(categories[p.category])} · {p.author}
                </span>
              </div>
              <div className="col-span-2 flex flex-wrap items-center gap-2 text-sm text-muted sm:col-span-1 sm:grid sm:justify-items-end">
                <Tag
                  tone={active === "published" ? "green" : active === "scheduled" ? "gold" : "grey"}
                >
                  {t(labels[active])}
                </Tag>
                {p.releaseAt && active !== "archived"
                  ? articleDate(p.releaseAt, lang, true)
                  : t("Sin fecha")}
              </div>
            </Link>
          );
        })}
      </div>
      <p className="body-small text-muted">{t("Hora de Madrid")} · Europe/Madrid</p>
    </>
  );
}
