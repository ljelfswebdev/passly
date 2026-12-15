"use client";
import { useLanguage } from "../ui/Language";
import Image from "next/image";
import { useState } from "react";
import { request } from "@/lib/client";

export default function CoverField({
  cover,
  change,
  ready,
  blog = false,
  question = false,
  fallback = null,
  onBusy,
}) {
  const { t: tr } = useLanguage();

  const [state, setState] = useState({});
  async function handle(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return setState({ error: tr("El archivo supera los 3 MB.") });
    setState({ busy: true });
    onBusy?.(true);
    try {
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(new Error(tr("No se pudo leer la imagen.")));
        reader.readAsDataURL(file);
      });
      const result = await request("admin/cover", { image });
      change(result);
      setState({
        message: tr(
          question
            ? "Imagen subida. Guarda el borrador del simulacro para usarla."
            : blog
              ? "Imagen subida. Guarda el artículo para usarla."
              : "Imagen subida. Pulsa «Publicar cambios» para usarla.",
        ),
      });
    } catch (e) {
      setState({ error: e.message });
    } finally {
      onBusy?.(false);
    }
  }
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="h5 mb-3">
        {tr(question ? "Imagen de la pregunta" : "Imagen de portada")}
      </legend>
      {question && !cover ? null : fallback && !cover ? (
        fallback
      ) : (
        <Image
          className={
            question
              ? "h-auto w-full max-w-xl rounded-xl object-contain"
              : blog
                ? "aspect-[5/3] w-full rounded-xl object-cover"
                : "aspect-[5/2] w-full rounded-xl object-cover"
          }
          src={cover?.url || "/cambridge.webp"}
          width={1080}
          height={432}
          sizes="(max-width:768px) 90vw, 860px"
          alt={tr(question ? "Imagen de la pregunta" : "Vista previa de la portada")}
        />
      )}
      {ready ? (
        <label className="field">
          {tr("Subir a Cloudinary · JPG, PNG o WebP hasta 3 MB")}{" "}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={state.busy}
            onChange={handle}
          />
        </label>
      ) : (
        <p className="body-small text-muted">
          {tr("La subida a Cloudinary está desactivada en este entorno.")}{" "}
        </p>
      )}
      {cover && (
        <button
          type="button"
          disabled={state.busy}
          className="btn btn-primary-outline btn-small justify-self-start"
          onClick={() => {
            change(null);
            setState(
              question || blog
                ? {}
                : { message: tr("Pulsa «Publicar cambios» para recuperar la portada original.") },
            );
          }}
        >
          {tr(
            question ? "Quitar imagen" : blog ? "Usar ilustración" : "Usar portada original",
          )}{" "}
        </button>
      )}
      <span role="status" className="body-small">
        {state.busy ? tr("Subiendo imagen…") : state.message}
      </span>
      {state.error && (
        <p role="alert" className="text-error">
          {tr(state.error)}
        </p>
      )}
    </fieldset>
  );
}
