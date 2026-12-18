import Image from "next/image";
import { useRef } from "react";
import { actions, Button, useCopy } from "./Shared";

export default function InstagramPreview({ doc }) {
  const t = useCopy();
  const strip = useRef(null);
  if (doc.design === "reel") {
    const src = "/api/marketing/reels/" + doc._id + "?v=" + doc.v;
    return (
      <div className="flex min-w-0 flex-wrap items-start gap-5">
        <div className="grid min-w-0 w-[270px] max-w-full gap-2">
          <video
            src={src}
            controls
            playsInline
            preload="none"
            width={270}
            height={480}
            className="aspect-[9/16] w-full rounded-xl bg-slate-900"
            aria-label={doc.title}
          />
          <span className="body-small">
            {t("Pulsa reproducir para preparar el vídeo.", "Press play to render the video.")}
          </span>
        </div>
        <div className="grid min-w-0 flex-[1_1_15rem] gap-3">
          <strong>{t("Pie de foto", "Caption")}</strong>
          <p className="whitespace-pre-wrap wrap-anywhere" lang="es">
            {doc.body}
          </p>
          <a className="text-link" download={"passly-" + doc._id + ".mp4"} href={src}>
            {t("Descargar reel", "Download Reel")} · MP4 1080 × 1920 · 14 s
          </a>
          <details>
            <summary className="cursor-pointer font-semibold">
              {t("Texto del vídeo", "Video transcript")}
            </summary>
            <p lang="es" className="mt-2 wrap-anywhere">
              {[doc.title, doc.card, ...doc.options].join(" · ")}
            </p>
            <p lang="es" className="mt-2 wrap-anywhere">
              {doc.answer} · {doc.explanation}
            </p>
          </details>
        </div>
      </div>
    );
  }
  const graphic = "/api/marketing/instagram/" + doc._id + "?v=" + doc.v;
  const slides = [
    {
      url: graphic,
      label: doc.design ? t("Reto", "Challenge") : t("Imagen", "Image"),
      alt: [doc.title, doc.card, ...(doc.options || [])].filter(Boolean).join(" · "),
    },
  ];
  if (doc.design)
    slides.push({
      url: graphic + "&slide=2",
      label: t("Solución", "Answer"),
      alt: doc.answer + " · " + doc.explanation,
    });
  return (
    <div className="flex min-w-0 flex-wrap items-start gap-5">
      <div className="grid w-[320px] max-w-full min-w-0 gap-2">
        <div
          className="flex min-w-0 snap-x snap-mandatory overflow-x-auto rounded-xl border border-line"
          ref={strip}
        >
          {slides.map((slide) => (
            <Image
              key={slide.url}
              src={slide.url}
              unoptimized
              width={320}
              height={400}
              alt={slide.alt}
              lang="es"
              className="h-auto w-full shrink-0 snap-start"
            />
          ))}
        </div>
        {doc.design && (
          <div className={actions}>
            {slides.map((slide, i) => (
              <Button
                key={slide.url}
                onClick={() => strip.current.scrollTo({ left: i * strip.current.clientWidth })}
              >
                {i + 1} · {slide.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="grid min-w-0 flex-[1_1_15rem] gap-3">
        <p className="whitespace-pre-wrap wrap-anywhere" lang="es">
          {doc.body}
        </p>
        {slides.map((slide, i) => (
          <a
            key={slide.url}
            className="text-link"
            download={"passly-" + doc._id + "-" + (i + 1) + ".jpg"}
            href={slide.url}
          >
            {t("Descargar", "Download")} · {slide.label} · JPEG 1080 × 1350
          </a>
        ))}
      </div>
    </div>
  );
}
