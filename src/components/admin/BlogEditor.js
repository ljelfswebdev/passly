"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { request } from "@/lib/client";
import { choicesIn } from "@/lib/admin/messages";
import {
  categories,
  certificates,
  artwork,
  madridInput,
  fromMadrid,
  slugify,
} from "@/lib/blog/shared";
import { useLanguage } from "../ui/Language";
import SelectField from "@/components/ui/SelectField";
import { Tag, Back } from "../ui/Shared";
import Article from "../blog/Article";
import Cover from "../blog/Cover";
import CoverField from "./CoverField";

const empty = {
  title: "",
  excerpt: "",
  body: "",
  author: "Equipo Passly",
  category: "estudio",
  exam: "general",
  art: "planner",
  cover: null,
};

export default function BlogEditor({ initial, base, canPublish, canUpload, current, statusLabel }) {
  const { lang, t } = useLanguage(),
    en = lang === "en";
  const [originalPost] = useState(initial || empty);
  const [post, set] = useState(originalPost);
  const [custom, slug] = useState(null);
  const [preview, show] = useState(false);
  const [sending, setSending] = useState(false),
    [uploading, setUploading] = useState(false),
    [error, fail] = useState("");
  const wasLive = initial?.state === "release";
  const original = wasLive ? madridInput(initial.releaseAt) : "";
  const [date, changeDate] = useState(original);
  const id = initial?._id ?? custom ?? slugify(post.title);
  const saveAction = wasLive && date === original ? "save" : date ? "schedule" : "publish";
  const verb =
    saveAction === "save"
      ? "Guardar cambios"
      : date
        ? current === "scheduled"
          ? "Reprogramar"
          : "Programar"
        : "Publicar ahora";
  const dirty = post !== originalPost || custom !== null || date !== original;
  const complete = useRef(false);
  const dateField = useRef(null);
  const locked = !canPublish && wasLive;
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      if (!complete.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function update(key, value) {
    set((p) => ({ ...p, [key]: value }));
    fail("");
  }
  async function save(action) {
    if (sending || uploading || locked) return;
    if (action !== "archive" && action !== "draft" && !dateField.current?.reportValidity()) return;
    if (
      action === "archive" &&
      !window.confirm(
        en
          ? "Archive this post and remove it from the public blog? Unsaved changes will be lost."
          : "¿Archivar este artículo y retirarlo del blog? Se perderán los cambios sin guardar.",
      )
    )
      return;
    if (
      wasLive &&
      action === "draft" &&
      !window.confirm(
        en
          ? "Move this post to drafts and cancel its publication?"
          : "¿Pasar el artículo a borradores y cancelar su publicación?",
      )
    )
      return;
    if (
      action === "schedule" &&
      current === "published" &&
      !window.confirm(
        en
          ? "Hide this post until the new release date?"
          : "¿Ocultar el artículo hasta la nueva fecha de publicación?",
      )
    )
      return;
    fail("");
    setSending(true);
    try {
      const saved = await request("admin/blog", {
        _id: id,
        version: initial?.v || 0,
        action,
        date,
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        author: post.author,
        category: post.category,
        exam: post.exam,
        art: post.art,
        coverId: post.cover?.id || null,
      });
      complete.current = true;
      window.location.assign(action === "archive" ? base : base + "/" + saved.id);
    } catch (e) {
      fail(e.message);
      setSending(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Back href={base}>{t("Volver al blog")}</Back>
        <div className="flex flex-wrap items-center gap-3">
          <Tag tone={current === "scheduled" ? "gold" : current === "published" ? "green" : "grey"}>
            {statusLabel}
          </Tag>
          {current === "published" && (
            <Link className="text-link" target="_blank" href={"/blog/" + id}>
              {t("Ver artículo")}
            </Link>
          )}
          <button
            type="button"
            className="btn btn-primary-outline btn-small"
            disabled={uploading}
            aria-pressed={preview}
            onClick={() => show(!preview)}
          >
            {t(preview ? "Editar" : "Vista previa")}
          </button>
        </div>
      </div>
      {preview ? (
        <div className="panel">
          <Article preview post={{ ...post, releaseAt: fromMadrid(date) }} />
        </div>
      ) : (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <fieldset disabled={locked || sending} className="panel grid min-w-0 gap-5">
            <label className="field">
              {t("Título")}
              <input
                lang="es"
                value={post.title}
                maxLength={140}
                onChange={(e) => update("title", e.target.value)}
                required
              />
            </label>
            <label className="field">
              URL
              <div className="flex min-w-0 items-center gap-2 font-normal">
                <span className="text-sm text-muted">/blog/</span>
                <input
                  aria-label="URL"
                  value={id}
                  disabled={!!initial}
                  maxLength={90}
                  onChange={(e) => slug(e.target.value)}
                  onBlur={() => !initial && custom !== null && slug(slugify(custom) || null)}
                  required
                />
              </div>
            </label>
            <label className="field">
              {t("Extracto")}
              <textarea
                lang="es"
                value={post.excerpt}
                maxLength={320}
                onChange={(e) => update("excerpt", e.target.value)}
              />
            </label>
            <label className="field">
              {t("Contenido")}
              <textarea
                lang="es"
                value={post.body}
                rows={15}
                maxLength={50000}
                aria-describedby="blog-format"
                onChange={(e) => update("body", e.target.value)}
              />
              <span id="blog-format" className="text-sm font-normal text-muted">
                {en
                  ? "Start a heading with ## or a list item with a hyphen (-). Use **bold** for emphasis."
                  : "Usa ## para los títulos, - para las listas y **negrita** para destacar texto."}
              </span>
            </label>
            <label className="field">
              {t("Autor")}
              <input
                lang="es"
                maxLength={70}
                value={post.author}
                onChange={(e) => update("author", e.target.value)}
              />
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <SelectField
                label={t("Categoría")}
                choices={choicesIn(t, categories)}
                value={post.category}
                onChange={(v) => update("category", v)}
                disabled={locked || sending}
              />
              <SelectField
                label={t("Certificado")}
                choices={choicesIn(t, certificates)}
                value={post.exam}
                onChange={(v) => update("exam", v)}
                disabled={locked || sending}
              />
            </div>
            {!post.cover && (
              <SelectField
                label={t("Ilustración")}
                choices={choicesIn(t, artwork)}
                value={post.art}
                onChange={(v) => update("art", v)}
                disabled={locked || sending}
              />
            )}
            <CoverField
              blog
              cover={post.cover}
              change={(v) => update("cover", v)}
              ready={canUpload}
              onBusy={setUploading}
              fallback={
                <div className="aspect-[5/3] w-full overflow-hidden rounded-lg">
                  <Cover post={post} />
                </div>
              }
            />
          </fieldset>
          <aside className="panel grid min-w-0 gap-4 xl:sticky xl:top-5">
            <h2 className="h4">{t("Publicación")}</h2>
            {locked ? (
              <p>
                {en
                  ? "Only an administrator can change a published or scheduled post."
                  : "Solo un administrador puede modificar un artículo publicado o programado."}
              </p>
            ) : (
              <>
                {canPublish && (
                  <>
                    <label className="field">
                      {t("Fecha de publicación")}
                      <input
                        type="datetime-local"
                        ref={dateField}
                        value={date}
                        onChange={(e) => {
                          changeDate(e.target.value);
                          fail("");
                        }}
                      />
                      <span className="text-sm font-normal text-muted">{t("Hora de Madrid")}</span>
                    </label>
                    <p className="text-sm text-muted">
                      {en
                        ? "Set a future date to schedule a post. Leave it blank to publish immediately."
                        : "Elige una fecha futura para programar la publicación. Déjala en blanco para publicar ahora."}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={sending || uploading}
                      onClick={() => save(saveAction)}
                    >
                      {t(verb)}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-primary-outline"
                  disabled={sending || uploading}
                  onClick={() => save("draft")}
                >
                  {t(wasLive ? "Volver a borrador" : "Guardar borrador")}
                </button>
                {canPublish && initial && current !== "archived" && (
                  <button
                    type="button"
                    className="min-h-11 text-sm font-bold text-error"
                    disabled={sending || uploading}
                    onClick={() => save("archive")}
                  >
                    {t("Archivar")}
                  </button>
                )}
                {sending && <p role="status">{t("Un momento…")}</p>}
                {error && (
                  <p className="text-sm text-error" role="alert">
                    {t(error)}
                  </p>
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
